// The news job: read all active sources, find new items, let Claude write the stories,
// publish them and notify subscribers. Runs every 3 hours (and from the admin page).
//
// The free Cloudflare plan allows 50 requests (feeds, database, Claude, Telegram…) per worker run, so the
// job is a list of steps, each done in its own run (a cron tick every 5 minutes, or a click in the admin):
//   collect × N  — read a group of sources, keep their new items in pending_items
//   write        — choose items, Claude, publish
//   notify × N   — send notifications in small batches
// Progress is kept in the "job" table between steps.
import type { NewsItem } from '../lib/types';
import type { Source } from '../lib/admin-validate';
import { getSetting, insertStory, listSources, missingRussian, recentTitles, setRussian, sourceStatus } from './db';
import { readSource, READABLE_TYPES, searchTerms, type FeedItem } from './feeds';
import { cancelBatch, collectBatch, MAX_STORIES_PER_RUN, submitBatch, translateToRussian, writeStories, type Draft, type SkippedDuplicate, type WriteResult } from './summarize';
import { sendStories } from './telegram';
import { pushStories } from './push';
import { nowIso, type Env } from './env';
import { BREAKING_HOURS, BREAKING_PER_DAY, yerevanDayStart, yerevanHour } from './digest';

const MAX_AGE_HOURS = 36;   // older feed items are ignored
const MAX_CANDIDATES = 60;  // items sent to Claude per run
const SEEN_DAYS = 14;       // how long we remember items we already looked at

const GROUP_REQUESTS = 24;  // feed requests per collect step (the rest of its 50 is for retries and the database)
const EVERY_HOURS = 3;      // how often the cron starts a new job
const BATCH_WAIT_MS = 3 * 3600e3; // a Claude batch not answered within 3 hours is replaced by an instant request
const SENDS_PER_STEP = 35;  // notifications per notify step

export type RunResult = { fetched: number; candidates: number; published: number; costUsd: number; log: string[] };

type Notify = { kind: 'telegram' | 'push'; offset: number; limit: number };
type Job = RunResult & {
  started: string; trigger: 'cron' | 'admin'; step: number;
  groups: string[][];        // source ids per collect step
  stories: string[];         // published story ids
  notify: Notify[] | null;   // notify steps (planned after the write step)
  sent: { telegram: number; push: number };
  /** The Claude batch we are waiting for (write step), with the items it was given */
  batch?: { id: string; at: string; candidates: FeedItem[] };
};
export type StepResult = { done: boolean; busy?: boolean; waiting?: boolean; step?: string; log: string[] };

const slug = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 70).replace(/-$/, '');

async function hash(s: string) {
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 3).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Claude spending since the 1st of this month (UTC). */
export async function spentThisMonth(db: D1Database) {
  const r = await db.prepare('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM runs WHERE started_at >= ?').bind(nowIso().slice(0, 7)).first<{ c: number }>();
  return r?.c || 0;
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
    importance: Math.min(5, Math.max(1, Math.round(d.importance || 3))),
    date: dates[0] || nowIso(),
    title: { en: d.title_en.trim(), hy: d.title_hy.trim(), ...(d.title_ru?.trim() ? { ru: d.title_ru.trim() } : {}) },
    summary: { en: d.summary_en.trim(), hy: d.summary_hy.trim(), ...(d.summary_ru?.trim() ? { ru: d.summary_ru.trim() } : {}) },
    source: { name: main.sourceName, url: main.url },
    media: video?.youtubeId ? { type: 'youtube', id: video.youtubeId } : { type: 'artwork' },
    // Medium-confidence duplicates wait in the admin's review list instead of being published
    ...(d.duplicate?.confidence === 'medium' ? { review: { confidence: 'medium' as const, of: d.duplicate.of, reason: d.duplicate.reason } } : {}),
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

/** Collect step: read a group of sources, save their status, keep their recent items. */
async function collect(env: Env, job: Job, sources: Source[]) {
  const db = env.DB;
  const started = job.started;
  const checkedBefore = await sourceStatus(db);
  const results = await Promise.allSettled(sources.map(readSource));
  const all: FeedItem[] = [];
  const status = results.map((r, i) => {
    const s = sources[i];
    if (r.status === 'fulfilled') all.push(...r.value);
    else job.log.push(`✗ ${s.name}: ${(r.reason as Error)?.message || r.reason}`);
    return db.prepare(`INSERT INTO source_status (id, checked_at, ok, items, error) VALUES (?, ?, ?, ?, ?)
                       ON CONFLICT (id) DO UPDATE SET checked_at = excluded.checked_at, ok = excluded.ok, items = excluded.items, error = excluded.error`)
      .bind(s.id, started, r.status === 'fulfilled' ? 1 : 0, r.status === 'fulfilled' ? r.value.length : 0,
        r.status === 'rejected' ? String((r.reason as Error)?.message || r.reason).slice(0, 200) : null);
  });
  job.fetched += all.length;

  // Some feeds (e.g. Formula1.com) have no dates. The first time we read such a feed we only
  // remember its current items; after that, a new undated item counts as published now.
  const baseline = all.filter(x => !x.date && !checkedBefore[x.sourceId]?.ok);
  for (const x of all) if (!x.date && checkedBefore[x.sourceId]?.ok) x.date = started;
  // Some feeds date posts in the future (scheduled articles): treat those as published now
  const soon = new Date(Date.now() + 3600e3).toISOString();
  for (const x of all) if (x.date && x.date > soon) x.date = started;
  const writes: D1PreparedStatement[] = [...status];
  if (baseline.length) {
    const known = await unseen(db, baseline);
    known.forEach(c => writes.push(db.prepare('INSERT OR IGNORE INTO seen (url, source_id, title, story_id, seen_at) VALUES (?, ?, ?, NULL, ?)')
      .bind(c.url, c.sourceId, c.title.slice(0, 300), started)));
    job.log.push(`${known.length} undated items remembered as already seen (first check of their feed).`);
  }
  // Recent items we have not seen yet wait in pending_items for the write step
  const cutoff = new Date(Date.now() - MAX_AGE_HOURS * 3600e3).toISOString();
  const fresh = await unseen(db, all.filter(x => x.date && x.date >= cutoff));
  fresh.forEach(x => writes.push(db.prepare('INSERT OR IGNORE INTO pending_items (url, data) VALUES (?, ?)').bind(x.url, JSON.stringify(x))));
  for (let i = 0; i < writes.length; i += 100) await db.batch(writes.slice(i, i + 100));
}

/** Write step: choose new items, let Claude write the stories, publish them, plan the notifications. */
async function write(env: Env, job: Job): Promise<'wait' | void> {
  const db = env.DB;
  const log = (s: string) => job.log.push(s);
  const instant = async (candidates: FeedItem[]) => writeStories(env, candidates, await recentTitles(db));
  let candidates: FeedItem[];
  let r: WriteResult;

  if (job.batch) {
    // Second part: Claude's batch answer
    candidates = job.batch.candidates;
    try {
      const got = await collectBatch(env, job.batch.id, candidates);
      if (got) r = got;
      else if (Date.now() - Date.parse(job.batch.at) < BATCH_WAIT_MS) return 'wait';
      else {
        await cancelBatch(env, job.batch.id);
        log('The batch took over 3 hours, so Claude was asked directly (full price).');
        r = await instant(candidates);
      }
    } catch (err) {
      job.costUsd += (err as { costUsd?: number }).costUsd || 0;
      log(`Batch: ${(err as Error).message}. Asking Claude directly (full price).`);
      try { r = await instant(candidates); } catch (err2) {
        job.costUsd += (err2 as { costUsd?: number }).costUsd || 0;
        log(`Claude: ${(err2 as Error).message}`);
        job.batch = undefined;
        return; // items stay unseen, so the next job tries again
      }
    }
    job.batch = undefined;
  } else {
    // First part: choose the items and send them to Claude
    const { results } = await db.prepare('SELECT data FROM pending_items').all<{ data: string }>();
    const all = results.map(row => JSON.parse(row.data) as FeedItem);

    // One per link and per headline, newest first
    const byUrl = new Map<string, FeedItem>();
    const titles = new Set<string>();
    for (const it of all.sort((a, b) => b.date.localeCompare(a.date))) {
      const t = it.title.toLowerCase().replace(/\W+/g, ' ').trim();
      if (byUrl.has(it.url) || titles.has(t)) continue;
      byUrl.set(it.url, it);
      titles.add(t);
    }
    const fresh = await unseen(db, [...byUrl.values()]);
    candidates = fresh.slice(0, MAX_CANDIDATES);
    job.candidates = candidates.length;
    log(`${job.groups.flat().length} sources (${job.groups.length} groups), ${job.fetched} items, ${fresh.length} new${fresh.length > candidates.length ? ` (taking the newest ${candidates.length})` : ''}.`);
    if (!candidates.length) return;

    if (!env.ANTHROPIC_API_KEY) {
      log('ANTHROPIC_API_KEY is not set, so nothing was written. The items will be picked up once it is set.');
      return;
    }
    const budget = Number(env.NEWS_DAILY_BUDGET_USD || '1');
    const monthly = Number(env.NEWS_MONTHLY_BUDGET_USD || '14');
    const [spent, spentMonth] = await Promise.all([spentToday(db), spentThisMonth(db)]);
    if (spentMonth >= monthly) {
      log(`Monthly limit reached ($${spentMonth.toFixed(2)} of $${monthly}). Claude pauses until the 1st of next month (UTC); the site keeps its stories.`);
      return;
    }
    if (spent >= budget) {
      log(`Daily limit reached ($${spent.toFixed(2)} of $${budget}). Waiting until tomorrow (UTC).`);
      return;
    }
    try {
      job.batch = { id: await submitBatch(env, candidates, await recentTitles(db)), at: nowIso(), candidates };
      log(`Sent ${candidates.length} items to Claude in batch mode (half price); the answer usually comes within an hour.`);
      return 'wait';
    } catch (err) {
      log(`Batch could not be sent (${(err as Error).message}). Asking Claude directly (full price).`);
      try { r = await instant(candidates); } catch (err2) {
        job.costUsd += (err2 as { costUsd?: number }).costUsd || 0;
        log(`Claude: ${(err2 as Error).message}`);
        return;
      }
    }
  }

  const drafts = r.drafts;
  const skippedDup = r.skipped;
  job.costUsd += r.costUsd;
  log(`${r.model}: ${drafts.length} stories from ${candidates.length} items ($${r.costUsd.toFixed(3)}).`);

  const stories = await Promise.all(drafts.slice(0, MAX_STORIES_PER_RUN).map(d => toStory(d, candidates)));
  const storyOf = new Map<number, string>();
  drafts.forEach((d, i) => d.sources.forEach(n => storyOf.set(n, stories[i].id)));
  await db.batch([
    ...stories.map(s => insertStory(db, s)),
    ...candidates.map((c, i) => db.prepare('INSERT OR IGNORE INTO seen (url, source_id, title, story_id, seen_at) VALUES (?, ?, ?, ?, ?)')
      .bind(c.url, c.sourceId, c.title.slice(0, 300), storyOf.get(i + 1) ?? null, job.started)),
    db.prepare('DELETE FROM seen WHERE seen_at < ?').bind(new Date(Date.now() - SEEN_DAYS * 86400e3).toISOString()),
  ]);
  const published = stories.filter(s => !s.review);
  job.published = published.length;
  // Breaking news (importance 5) goes to subscribers right away, in the daytime and at most twice a day.
  // Everything else waits for the digest at 09:00 / 19:00 (see digest.ts).
  const hour = yerevanHour();
  const daytime = hour >= BREAKING_HOURS[0] && hour < BREAKING_HOURS[1];
  const sentToday = (await db.prepare('SELECT COUNT(*) AS n FROM news WHERE importance = 5 AND notified = 1 AND created_at >= ?').bind(yerevanDayStart()).first<{ n: number }>())?.n || 0;
  const breaking = daytime ? published.filter(s => s.importance === 5).slice(0, Math.max(0, BREAKING_PER_DAY - sentToday)) : [];
  job.stories = breaking.map(s => s.id);
  published.forEach(s => {
    const d = drafts[stories.indexOf(s)];
    log(`+ [${s.category} ★${s.importance}]${breaking.includes(s) ? ' ⚡ BREAKING, sent now:' : ''} ${s.title.en}${d?.duplicate?.confidence === 'low' ? `  (related to: ${d.duplicate.of})` : ''}`);
  });
  stories.filter(s => s.review).forEach(s => log(`? For review, may repeat "${s.review!.of}": ${s.title.en} — ${s.review!.reason}`));
  // Certain (high-confidence) duplicates: not written and not kept anywhere, only counted
  const dupOf = new Map<number, SkippedDuplicate>();
  skippedDup.forEach(d => d.sources.forEach(n => dupOf.set(n, d)));
  if (dupOf.size) log(`${dupOf.size} items skipped as certain duplicates of stories we already have.`);
  const skipped = candidates.filter((_, i) => !storyOf.has(i + 1) && !dupOf.has(i + 1));
  if (skipped.length) {
    log(`Skipped ${skipped.length} (not news for us):`);
    skipped.slice(0, 40).forEach(c => log(`  · ${c.sourceName}: ${c.title.slice(0, 110)}`));
  }
  const heldBreaking = published.filter(s => s.importance === 5 && !breaking.includes(s)).length;
  if (heldBreaking) log(`${heldBreaking} breaking ${heldBreaking === 1 ? 'story waits' : 'stories wait'} for the next digest (${daytime ? 'daily limit reached' : 'night time in Armenia'}).`);
  if (published.length > breaking.length) log(`The other stories go into the next digest (09:00 / 19:00 Yerevan).`);
  job.notify = await planNotify(env, breaking.length);
}

/** Notification batches: Telegram sends one message per story per subscriber, push one signal per subscriber. */
async function planNotify(env: Env, storyCount: number): Promise<Notify[]> {
  if (!storyCount) return [];
  const [tg, push] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM tg_subs').first<{ n: number }>(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM push_subs').first<{ n: number }>(),
  ]);
  const tgPer = Math.max(1, Math.floor(SENDS_PER_STEP / storyCount));
  const out: Notify[] = [];
  for (let o = 0; o < (tg?.n || 0); o += tgPer) out.push({ kind: 'telegram', offset: o, limit: tgPer });
  for (let o = 0; o < (push?.n || 0); o += SENDS_PER_STEP) out.push({ kind: 'push', offset: o, limit: SENDS_PER_STEP });
  return out;
}

/** Sends stories to one slice of the subscribers. */
export async function notifySlice(env: Env, storyIds: string[], n: Notify, breaking = true) {
  if (!storyIds.length) return 0;
  const { results } = await env.DB.prepare(`SELECT * FROM news WHERE id IN (${storyIds.map(() => '?').join(',')})`).bind(...storyIds).all<Record<string, string>>();
  const stories: NewsItem[] = results.map(r => ({
    id: r.id, category: r.category as NewsItem['category'], date: r.date,
    title: { en: r.title_en, hy: r.title_hy, ru: r.title_ru || undefined }, summary: { en: r.summary_en, hy: r.summary_hy, ru: r.summary_ru || undefined },
  }));
  const slice = { offset: n.offset, limit: n.limit };
  return n.kind === 'telegram' ? sendStories(env, stories, slice, breaking) : pushStories(env, stories, slice);
}

/** For a story added by hand: notify everyone now if few subscribers, else leave it to the next job steps. */
export async function notifyStory(env: Env, storyId: string) {
  const plan = await planNotify(env, 1);
  let sent = 0;
  for (const n of plan.slice(0, 2)) sent += await notifySlice(env, [storyId], n, false).catch(() => 0);
  return sent;
}

const STEP_LOCK_MS = 120e3;

/**
 * Adds Russian to stories that lack it (older stories, or a failed translation of a manual one), up to 15 per job.
 * Returns the cost. Never throws: the stories stay readable in English meanwhile.
 */
export async function fillRussian(env: Env, log: string[], limit = 15) {
  if (!env.ANTHROPIC_API_KEY) return 0;
  const missing = await missingRussian(env.DB, limit);
  if (!missing.length) return 0;
  if ((await spentThisMonth(env.DB)) >= Number(env.NEWS_MONTHLY_BUDGET_USD || '14')) return 0;
  try {
    const { stories, costUsd } = await translateToRussian(env, missing);
    if (stories.length) await env.DB.batch(stories.map(r => setRussian(env.DB, r.id, r.title_ru.trim(), r.summary_ru.trim())));
    log.push(`Russian added to ${stories.length} earlier ${stories.length === 1 ? 'story' : 'stories'} ($${costUsd.toFixed(3)}).`);
    return costUsd;
  } catch (err) {
    log.push(`Russian translation: ${(err as Error).message}`);
    return (err as { costUsd?: number }).costUsd || 0;
  }
}

async function finish(db: D1Database, job: Job) {
  if (job.stories.length) await db.batch(job.stories.map(id => db.prepare('UPDATE news SET notified = 1 WHERE id = ?').bind(id)));
  if (job.notify?.length) job.log.push(`Notified: ${job.sent.telegram} Telegram messages, ${job.sent.push} browsers.`);
  await db.batch([
    db.prepare('INSERT INTO runs (started_at, trigger, fetched, candidates, published, cost_usd, log) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(job.started, job.trigger, job.fetched, job.candidates, job.published, job.costUsd, job.log.join('\n')),
    db.prepare('DELETE FROM runs WHERE started_at < ?').bind(new Date(Date.now() - 30 * 86400e3).toISOString()),
    db.prepare('DELETE FROM pending_items'),
    db.prepare('DELETE FROM job'),
  ]);
}

/**
 * Does the next step of the news job, starting a job first when one is due (cron) or asked for (admin).
 * Safe to call often: only one step runs at a time.
 */
export async function newsStep(env: Env, trigger: 'cron' | 'admin', start = false): Promise<StepResult> {
  const db = env.DB;
  let row = await db.prepare('SELECT data, lock_until FROM job WHERE id = 1').first<{ data: string; lock_until: string | null }>();

  if (!row) {
    if (trigger === 'cron') {
      if ((await getSetting(db, 'paused')) === '1') return { done: true, log: ['Paused in the admin page.'] };
      const last = await db.prepare("SELECT started_at FROM runs WHERE trigger NOT IN ('digest', 'translate') ORDER BY id DESC LIMIT 1").first<{ started_at: string }>();
      // Due every 3 hours (a few minutes of slack for the 5-minute ticks)
      const due = !last || Date.now() - Date.parse(last.started_at) > EVERY_HOURS * 3600e3 - 15 * 60e3;
      if (!due) return { done: true, log: [] };
    } else if (!start) return { done: true, log: [] };
    const sources = (await listSources(db)).filter(s => s.active && READABLE_TYPES.includes(s.type));
    const job: Job = {
      started: nowIso(), trigger, step: 0, groups: groups(sources).map(g => g.map(s => s.id)),
      stories: [], notify: null, sent: { telegram: 0, push: 0 },
      fetched: 0, candidates: 0, published: 0, costUsd: 0, log: [],
    };
    await db.prepare('INSERT OR IGNORE INTO job (id, data) VALUES (1, ?)').bind(JSON.stringify(job)).run();
    row = await db.prepare('SELECT data, lock_until FROM job WHERE id = 1').first();
    if (!row) return { done: true, log: [] };
  }

  // Claim the job for this step (another tick or click may be running one)
  const now = new Date();
  const claim = await db.prepare('UPDATE job SET lock_until = ? WHERE id = 1 AND (lock_until IS NULL OR lock_until < ?)')
    .bind(new Date(now.getTime() + STEP_LOCK_MS).toISOString(), now.toISOString()).run();
  if (!claim.meta.changes) return { done: false, busy: true, log: [] };

  const job = JSON.parse(row.data) as Job;
  const before = job.log.length;
  const nGroups = job.groups.length;
  let step = '';
  try {
    if (job.step < nGroups) {
      step = `Reading sources ${job.step + 1}/${nGroups}`;
      const ids = new Set(job.groups[job.step]);
      await collect(env, job, (await listSources(db)).filter(s => ids.has(s.id)));
    } else if (job.step === nGroups) {
      step = job.batch ? 'Waiting for Claude (batch mode)' : 'Choosing and writing stories';
      if ((await write(env, job)) === 'wait') {
        await db.prepare('UPDATE job SET data = ?, lock_until = NULL WHERE id = 1').bind(JSON.stringify(job)).run();
        return { done: false, waiting: true, step: 'Claude is writing in batch mode (usually under an hour)', log: job.log.slice(before) };
      }
      if (!job.notify) job.notify = [];
      await fillRussian(env, job.log).then(c => { job.costUsd += c; });
    } else {
      const n = job.notify?.[job.step - nGroups - 1];
      if (n) {
        step = `Sending notifications ${job.step - nGroups}/${job.notify!.length}`;
        job.sent[n.kind] += await notifySlice(env, job.stories, n).catch(e => (job.log.push(`${n.kind}: ${(e as Error).message}`), 0));
      }
    }
  } catch (err) {
    job.log.push(`Error (${step}): ${(err as Error).message}`);
    if (job.step >= nGroups) job.notify = []; // finish rather than retry the write step forever
  }
  job.step++;
  const done = job.step > nGroups + (job.notify?.length ?? Infinity);
  if (done) await finish(db, job);
  else await db.prepare('UPDATE job SET data = ?, lock_until = NULL WHERE id = 1').bind(JSON.stringify(job)).run();
  return { done, step, log: job.log.slice(before) };
}

/** Stops a job that got stuck (e.g. a worker run was cut off), keeping its log. */
export async function clearStuckJob(db: D1Database) {
  const row = await db.prepare('SELECT data, lock_until FROM job WHERE id = 1').first<{ data: string; lock_until: string | null }>();
  if (!row) return;
  const job = JSON.parse(row.data) as Job;
  if (Date.now() - Date.parse(job.started) > 5 * 3600e3) {
    job.log.push('Stopped: the job did not finish within 5 hours.');
    job.notify = [];
    await finish(db, job);
  }
}
