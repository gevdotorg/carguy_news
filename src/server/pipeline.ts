// The news job: read all active sources, find new items, let Claude write the stories,
// publish them and notify subscribers. Runs every 2 hours (and from the admin page).
//
// The free Cloudflare plan allows 50 requests (feeds, database, Claude, Telegram…) per run, so the job is
// split into steps that call this same worker again ("hops"), each with its own allowance:
//   collect × N  — read a group of sources
//   main run     — choose new items, Claude, publish
//   notify × N   — send notifications in small batches
import type { NewsItem } from '../lib/types';
import type { Source } from '../lib/admin-validate';
import { getSetting, insertStory, listSources, recentTitles, sourceStatus } from './db';
import { readSource, READABLE_TYPES, searchTerms, type FeedItem } from './feeds';
import { MAX_STORIES_PER_RUN, writeStories, type Draft } from './summarize';
import { sendStories } from './telegram';
import { pushStories } from './push';
import { nowIso, siteUrl, type Env } from './env';

const MAX_AGE_HOURS = 36;   // older feed items are ignored
const MAX_CANDIDATES = 60;  // items sent to Claude per run
const SEEN_DAYS = 14;       // how long we remember items we already looked at

const GROUP_REQUESTS = 28;  // feed requests per collect step (the rest of its 50 is for the database)
const SENDS_PER_STEP = 35;  // notifications per notify step

export type RunResult = { fetched: number; candidates: number; published: number; costUsd: number; log: string[] };

const slug = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 70).replace(/-$/, '');

async function hash(s: string) {
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 3).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function spentToday(db: D1Database) {
  const day = nowIso().slice(0, 10);
  const r = await db.prepare('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM runs WHERE started_at >= ?').bind(day).first<{ c: number }>();
  return r?.c || 0;
}

async function unseen(db: D1Database, items: FeedItem[]) {
  const known = new Set<string>();
  for (let i = 0; i < items.length; i += 90) {
    const part = items.slice(i, i + 90);
    const { results } = await db.prepare(`SELECT url FROM seen WHERE url IN (${part.map(() => '?').join(',')})`).bind(...part.map(x => x.url)).all<{ url: string }>();
    results.forEach(r => known.add(r.url));
  }
  return items.filter(x => !known.has(x.url));
}

async function toStory(d: Draft, candidates: FeedItem[]): Promise<NewsItem> {
  const main = candidates[d.sources[0] - 1];
  const video = d.sources.map(n => candidates[n - 1]).find(c => c.youtubeId);
  const dates = d.sources.map(n => candidates[n - 1].date).filter(Boolean).sort();
  return {
    id: `${slug(d.title_en) || 'story'}-${await hash(main.url)}`,
    category: d.category,
    date: dates[0] || nowIso(),
    title: { en: d.title_en.trim(), hy: d.title_hy.trim() },
    summary: { en: d.summary_en.trim(), hy: d.summary_hy.trim() },
    source: { name: main.sourceName, url: main.url },
    media: video?.youtubeId ? { type: 'youtube', id: video.youtubeId } : { type: 'artwork' },
  };
}

/** A call to another step of the job, in a fresh run of this worker. */
export type Hop = <T>(path: string, body: unknown) => Promise<T>;

/** Hops through the worker's binding to itself (in production). Without it, steps run in-line. */
export function selfHop(env: Env): Hop | undefined {
  const self = env.WORKER_SELF_REFERENCE;
  if (!env.INTERNAL_SECRET || !self) return undefined;
  return async <T>(path: string, body: unknown) => {
    const res = await self.fetch(`${siteUrl(env)}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-key': env.INTERNAL_SECRET! },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return (await res.json()) as T;
  };
}

/** Requests a source needs: one per feed, one per search term (+1 for the Google News try). */
const cost = (s: Source) => (s.type === 'google-news' ? searchTerms(s.address).length + 1 : 1);

function groups(sources: Source[]) {
  const out: Source[][] = [];
  let cur: Source[] = [], used = 0;
  for (const s of sources) {
    const c = cost(s);
    if (cur.length && used + c > GROUP_REQUESTS) { out.push(cur); cur = []; used = 0; }
    cur.push(s); used += c;
  }
  if (cur.length) out.push(cur);
  return out;
}

export type Collected = { items: FeedItem[]; fetched: number; log: string[] };

/** Step "collect": read a group of sources, save their status, return their recent items. */
export async function collect(env: Env, sources: Source[], started: string): Promise<Collected> {
  const db = env.DB;
  const log: string[] = [];
  const checkedBefore = await sourceStatus(db);
  const results = await Promise.allSettled(sources.map(readSource));
  const all: FeedItem[] = [];
  const status = results.map((r, i) => {
    const s = sources[i];
    if (r.status === 'fulfilled') all.push(...r.value);
    else log.push(`✗ ${s.name}: ${(r.reason as Error)?.message || r.reason}`);
    return db.prepare(`INSERT INTO source_status (id, checked_at, ok, items, error) VALUES (?, ?, ?, ?, ?)
                       ON CONFLICT (id) DO UPDATE SET checked_at = excluded.checked_at, ok = excluded.ok, items = excluded.items, error = excluded.error`)
      .bind(s.id, started, r.status === 'fulfilled' ? 1 : 0, r.status === 'fulfilled' ? r.value.length : 0,
        r.status === 'rejected' ? String((r.reason as Error)?.message || r.reason).slice(0, 200) : null);
  });
  if (status.length) await db.batch(status);

  // Some feeds (e.g. Formula1.com) have no dates. The first time we read such a feed we only
  // remember its current items; after that, a new undated item counts as published now.
  const baseline = all.filter(x => !x.date && !checkedBefore[x.sourceId]?.ok);
  for (const x of all) if (!x.date && checkedBefore[x.sourceId]?.ok) x.date = started;
  // Some feeds date posts in the future (scheduled articles): treat those as published now
  const soon = new Date(Date.now() + 3600e3).toISOString();
  for (const x of all) if (x.date && x.date > soon) x.date = started;
  if (baseline.length) {
    const known = await unseen(db, baseline);
    for (let i = 0; i < known.length; i += 50) {
      await db.batch(known.slice(i, i + 50).map(c => db.prepare('INSERT OR IGNORE INTO seen (url, source_id, title, story_id, seen_at) VALUES (?, ?, ?, NULL, ?)')
        .bind(c.url, c.sourceId, c.title.slice(0, 300), started)));
    }
    log.push(`${known.length} undated items remembered as already seen (first check of their feed).`);
  }
  const cutoff = new Date(Date.now() - MAX_AGE_HOURS * 3600e3).toISOString();
  return { items: all.filter(x => x.date && x.date >= cutoff), fetched: all.length, log };
}

/** Step "notify": send stories to one slice of the subscribers. */
export async function notifySlice(env: Env, storyIds: string[], kind: 'telegram' | 'push', offset: number, limit: number) {
  const { results } = await env.DB.prepare(`SELECT * FROM news WHERE id IN (${storyIds.map(() => '?').join(',')})`).bind(...storyIds).all<Record<string, string>>();
  const stories: NewsItem[] = results.map(r => ({
    id: r.id, category: r.category as NewsItem['category'], date: r.date,
    title: { en: r.title_en, hy: r.title_hy }, summary: { en: r.summary_en, hy: r.summary_hy },
  }));
  return kind === 'telegram' ? sendStories(env, stories, { offset, limit }) : pushStories(env, stories, { offset, limit });
}

/** Sends new stories to everyone, in small batches (each batch is its own run when hops are available). */
export async function notifyAll(env: Env, stories: NewsItem[], hop?: Hop) {
  if (!stories.length) return { telegram: 0, push: 0 };
  const [tg, push] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM tg_subs').first<{ n: number }>(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM push_subs').first<{ n: number }>(),
  ]);
  const ids = stories.map(s => s.id);
  // Telegram: one message per story per subscriber; push: one signal per subscriber
  const tgPer = Math.max(1, Math.floor(SENDS_PER_STEP / stories.length));
  const jobs: { kind: 'telegram' | 'push'; offset: number; limit: number }[] = [];
  for (let o = 0; o < (tg?.n || 0); o += tgPer) jobs.push({ kind: 'telegram', offset: o, limit: tgPer });
  for (let o = 0; o < (push?.n || 0); o += SENDS_PER_STEP) jobs.push({ kind: 'push', offset: o, limit: SENDS_PER_STEP });
  const sent = { telegram: 0, push: 0 };
  await Promise.all(jobs.map(async j => {
    const n = hop
      ? (await hop<{ sent: number }>('/api/internal/notify', { ids, ...j }).catch(() => ({ sent: 0 }))).sent
      : await notifySlice(env, ids, j.kind, j.offset, j.limit).catch(() => 0);
    sent[j.kind] += n;
  }));
  return sent;
}

export async function runNews(env: Env, trigger: 'cron' | 'admin', hop?: Hop): Promise<RunResult> {
  const db = env.DB;
  const started = nowIso();
  const out: RunResult = { fetched: 0, candidates: 0, published: 0, costUsd: 0, log: [] };
  const log = (s: string) => out.log.push(s);

  try {
    if (trigger === 'cron' && (await getSetting(db, 'paused')) === '1') {
      log('Paused in the admin page.');
      return out;
    }

    // 1. Read every active source that has a feed, in groups
    const sources = (await listSources(db)).filter(s => s.active && READABLE_TYPES.includes(s.type));
    const parts = groups(sources);
    const collected = await Promise.all(parts.map(g =>
      (hop ? hop<Collected>('/api/internal/collect', { sources: g, started }) : collect(env, g, started))
        .catch(err => ({ items: [], fetched: 0, log: [`✗ group of ${g.length} sources: ${(err as Error).message}`] }) as Collected)));
    const all = collected.flatMap(c => c.items);
    collected.forEach(c => c.log.forEach(log));
    out.fetched = collected.reduce((n, c) => n + c.fetched, 0);

    // 2. Keep only items we have not seen yet (one per link and per headline)
    const byUrl = new Map<string, FeedItem>();
    const titles = new Set<string>();
    for (const it of all.sort((a, b) => b.date.localeCompare(a.date))) {
      const t = it.title.toLowerCase().replace(/\W+/g, ' ').trim();
      if (byUrl.has(it.url) || titles.has(t)) continue;
      byUrl.set(it.url, it);
      titles.add(t);
    }
    const fresh = await unseen(db, [...byUrl.values()]);
    const candidates = fresh.slice(0, MAX_CANDIDATES);
    out.candidates = candidates.length;
    log(`${sources.length} sources (${parts.length} groups), ${out.fetched} items, ${fresh.length} new${fresh.length > candidates.length ? ` (taking the newest ${candidates.length})` : ''}.`);
    if (!candidates.length) return out;

    // 3. Claude picks and writes the stories
    if (!env.ANTHROPIC_API_KEY) {
      log('ANTHROPIC_API_KEY is not set, so nothing was written. The items will be picked up once it is set.');
      return out;
    }
    const budget = Number(env.NEWS_DAILY_BUDGET_USD || '1.5');
    const spent = await spentToday(db);
    if (spent >= budget) {
      log(`Daily limit reached ($${spent.toFixed(2)} of $${budget}). Waiting until tomorrow (UTC).`);
      return out;
    }

    let drafts: Draft[] = [];
    try {
      const r = await writeStories(env, candidates, await recentTitles(db));
      drafts = r.drafts;
      out.costUsd = r.costUsd;
      log(`${r.model}: ${drafts.length} stories from ${candidates.length} items ($${r.costUsd.toFixed(3)}).`);
    } catch (err) {
      out.costUsd = (err as { costUsd?: number }).costUsd || 0;
      log(`Claude: ${(err as Error).message}`);
      return out; // items stay unseen, so the next run tries again
    }

    // 4. Publish and remember what we have seen
    const stories = await Promise.all(drafts.slice(0, MAX_STORIES_PER_RUN).map(d => toStory(d, candidates)));
    const storyOf = new Map<number, string>();
    drafts.forEach((d, i) => d.sources.forEach(n => storyOf.set(n, stories[i].id)));
    await db.batch([
      ...stories.map(s => insertStory(db, s)),
      ...candidates.map((c, i) => db.prepare('INSERT OR IGNORE INTO seen (url, source_id, title, story_id, seen_at) VALUES (?, ?, ?, ?, ?)')
        .bind(c.url, c.sourceId, c.title.slice(0, 300), storyOf.get(i + 1) ?? null, started)),
      db.prepare('DELETE FROM seen WHERE seen_at < ?').bind(new Date(Date.now() - SEEN_DAYS * 86400e3).toISOString()),
    ]);
    out.published = stories.length;
    stories.forEach(s => log(`+ [${s.category}] ${s.title.en}`));
    const skipped = candidates.filter((_, i) => !storyOf.has(i + 1));
    if (skipped.length) {
      log(`Skipped ${skipped.length} (not news, or already covered):`);
      skipped.slice(0, 40).forEach(c => log(`  · ${c.sourceName}: ${c.title.slice(0, 110)}`));
    }

    // 5. Notify subscribers
    if (stories.length) {
      const sent = await notifyAll(env, stories, hop);
      await db.batch(stories.map(s => db.prepare('UPDATE news SET notified = 1 WHERE id = ?').bind(s.id)));
      log(`Notified: ${sent.telegram} Telegram messages, ${sent.push} browsers.`);
    }
    return out;
  } catch (err) {
    log(`Error: ${(err as Error).message}`);
    return out;
  } finally {
    await db.prepare('INSERT INTO runs (started_at, trigger, fetched, candidates, published, cost_usd, log) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(started, trigger, out.fetched, out.candidates, out.published, out.costUsd, out.log.join('\n'))
      .run()
      .catch(() => {});
    await db.prepare('DELETE FROM runs WHERE started_at < ?').bind(new Date(Date.now() - 30 * 86400e3).toISOString()).run().catch(() => {});
  }
}
