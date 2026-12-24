// The news job: read all active sources, find new items, let Claude write the stories,
// publish them and notify subscribers. Runs every 2 hours (and from the admin page).
import type { NewsItem } from '../lib/types';
import { getSetting, insertStory, listSources, recentTitles, sourceStatus } from './db';
import { readSource, READABLE_TYPES, type FeedItem } from './feeds';
import { MAX_STORIES_PER_RUN, writeStories, type Draft } from './summarize';
import { sendStories } from './telegram';
import { pushStories } from './push';
import { nowIso, type Env } from './env';

const MAX_AGE_HOURS = 36;   // older feed items are ignored
const MAX_CANDIDATES = 40;  // items sent to Claude per run
const SEEN_DAYS = 14;       // how long we remember items we already looked at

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

export async function runNews(env: Env, trigger: 'cron' | 'admin'): Promise<RunResult> {
  const db = env.DB;
  const started = nowIso();
  const out: RunResult = { fetched: 0, candidates: 0, published: 0, costUsd: 0, log: [] };
  const log = (s: string) => out.log.push(s);

  try {
    if (trigger === 'cron' && (await getSetting(db, 'paused')) === '1') {
      log('Paused in the admin page.');
      return out;
    }

    // 1. Read every active source that has a feed
    const sources = (await listSources(db)).filter(s => s.active && READABLE_TYPES.includes(s.type));
    const checkedBefore = await sourceStatus(db);
    const results = await Promise.allSettled(sources.map(readSource));
    const all: FeedItem[] = [];
    const status = results.map((r, i) => {
      const s = sources[i];
      if (r.status === 'fulfilled') all.push(...r.value);
      else log(`✗ ${s.name}: ${(r.reason as Error)?.message || r.reason}`);
      return db.prepare(`INSERT INTO source_status (id, checked_at, ok, items, error) VALUES (?, ?, ?, ?, ?)
                         ON CONFLICT (id) DO UPDATE SET checked_at = excluded.checked_at, ok = excluded.ok, items = excluded.items, error = excluded.error`)
        .bind(s.id, started, r.status === 'fulfilled' ? 1 : 0, r.status === 'fulfilled' ? r.value.length : 0,
          r.status === 'rejected' ? String((r.reason as Error)?.message || r.reason).slice(0, 200) : null);
    });
    if (status.length) await db.batch(status);
    out.fetched = all.length;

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
      log(`${known.length} undated items remembered as already seen (first check of their feed).`);
    }

    // 2. Keep only recent items we have not seen yet (one per link and per headline)
    const cutoff = new Date(Date.now() - MAX_AGE_HOURS * 3600e3).toISOString();
    const byUrl = new Map<string, FeedItem>();
    const titles = new Set<string>();
    for (const it of all.filter(x => x.date && x.date >= cutoff).sort((a, b) => b.date.localeCompare(a.date))) {
      const t = it.title.toLowerCase().replace(/\W+/g, ' ').trim();
      if (byUrl.has(it.url) || titles.has(t)) continue;
      byUrl.set(it.url, it);
      titles.add(t);
    }
    const fresh = await unseen(db, [...byUrl.values()]);
    const candidates = fresh.slice(0, MAX_CANDIDATES);
    out.candidates = candidates.length;
    log(`${sources.length} sources, ${all.length} items, ${fresh.length} new${fresh.length > candidates.length ? ` (taking the newest ${candidates.length})` : ''}.`);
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

    // 4. Publish, remember what we have seen, notify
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

    if (stories.length) {
      const [tgSent, pushSent] = await Promise.all([
        sendStories(env, stories).catch(e => (log(`Telegram: ${(e as Error).message}`), 0)),
        pushStories(env, stories).catch(e => (log(`Push: ${(e as Error).message}`), 0)),
      ]);
      await db.batch(stories.map(s => db.prepare('UPDATE news SET notified = 1 WHERE id = ?').bind(s.id)));
      log(`Notified: ${tgSent} Telegram messages, ${pushSent} browsers.`);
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
