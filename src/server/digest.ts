// Twice-daily digests: at 09:00 and 19:00 Yerevan time each subscriber gets the 3 most important
// stories in their categories since the last digest (one Telegram message, one browser notification).
// Breaking news (importance 5) is sent right away by the news job instead, see pipeline.ts.
import type { NewsCategory, NewsItem } from '../lib/types';
import { getSetting, setSetting } from './db';
import { pushReady, sendPush } from './push';
import { sendDigest } from './telegram';
import { nowIso, type Env } from './env';

const TZ = 4;                       // Armenia: UTC+4 all year
const SLOTS = [{ key: 'am', hour: 9 }, { key: 'pm', hour: 19 }] as const;
const LATE_MS = 3 * 3600e3;         // a digest that could not go out within 3 hours is skipped
export const PER_DIGEST = 3;
const TG_PER_STEP = 30, PUSH_PER_STEP = 35;
export const BREAKING_HOURS = [8, 23]; // breaking news is sent between 08:00 and 23:00 Yerevan time
export const BREAKING_PER_DAY = 2;

export type DigestKey = 'am' | 'pm';
type State = {
  slot: string; key: DigestKey; since: string; until: string;
  tg: number; push: number; done: boolean; stories: number; sent: { telegram: number; push: number };
};

const yerevan = (d = new Date()) => new Date(d.getTime() + TZ * 3600e3); // read with getUTC*
export const yerevanHour = (d = new Date()) => yerevan(d).getUTCHours();
/** Start of today in Yerevan, as an ISO time. */
export function yerevanDayStart(d = new Date()) {
  const y = yerevan(d);
  return new Date(Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), y.getUTCDate()) - TZ * 3600e3).toISOString();
}

/** The digest slot we are in now (the latest one that has started today), if any. */
function currentSlot(now = new Date()) {
  const y = yerevan(now);
  for (const s of [...SLOTS].reverse()) {
    if (y.getUTCHours() < s.hour) continue;
    const at = Date.UTC(y.getUTCFullYear(), y.getUTCMonth(), y.getUTCDate(), s.hour) - TZ * 3600e3;
    return { id: `${y.toISOString().slice(0, 10)}-${s.key}`, key: s.key as DigestKey, at };
  }
  return null;
}

type Row = { id: string; category: string; importance: number; date: string; title_en: string; title_hy: string; summary_en: string; summary_hy: string; title_ru: string | null; summary_ru: string | null };
const toItem = (r: Row): NewsItem => ({
  id: r.id, category: r.category as NewsCategory, date: r.date, importance: r.importance,
  title: { en: r.title_en, hy: r.title_hy, ru: r.title_ru || undefined }, summary: { en: r.summary_en, hy: r.summary_hy, ru: r.summary_ru || undefined },
});

/** Stories published in the window that were not already sent as breaking news, most important first. */
export async function digestStories(db: D1Database, since: string, until: string) {
  const { results } = await db.prepare(`SELECT id, category, importance, date, title_en, title_hy, summary_en, summary_hy, title_ru, summary_ru FROM news
      WHERE status = 'published' AND notified = 0 AND created_at >= ? AND created_at < ?
      ORDER BY importance DESC, date DESC LIMIT 200`).bind(since, until).all<Row>();
  return results.map(toItem);
}

/** The top stories for one subscriber's categories. */
export const pickFor = (stories: NewsItem[], cats: string[]) => stories.filter(s => cats.includes(s.category)).slice(0, PER_DIGEST);

/**
 * Does one step of the current digest, if one is due (called every 5 minutes by the cron).
 * Returns active: false when there is nothing to do, so the tick can be used for the news job.
 */
export async function digestStep(env: Env): Promise<{ active: boolean }> {
  const db = env.DB;
  const slot = currentSlot();
  if (!slot || Date.now() - slot.at > LATE_MS) return { active: false };
  let st = JSON.parse((await getSetting(db, 'digest')) || 'null') as State | null;
  if (st?.slot === slot.id && st.done) return { active: false };

  if (!st || st.slot !== slot.id) {
    const until = nowIso();
    const last = await getSetting(db, 'digest_until');
    const earliest = new Date(Date.now() - 16 * 3600e3).toISOString();
    const since = last && last > earliest ? last : earliest;
    st = { slot: slot.id, key: slot.key, since, until, tg: 0, push: 0, done: false, stories: 0, sent: { telegram: 0, push: 0 } };
    st.stories = (await digestStories(db, since, until)).length;
  }

  const stories = await digestStories(db, st.since, st.until);
  const [tgCount, pushCount] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS n FROM tg_subs').first<{ n: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM push_subs').first<{ n: number }>(),
  ]);
  if (!stories.length) st.done = true;
  else if (env.TELEGRAM_BOT_TOKEN && st.tg < (tgCount?.n || 0)) {
    st.sent.telegram += await sendDigest(env, stories, st.key, { offset: st.tg, limit: TG_PER_STEP });
    st.tg += TG_PER_STEP;
  } else if (pushReady(env) && st.push < (pushCount?.n || 0)) {
    if (st.push === 0) await setSetting(db, 'last_push', JSON.stringify({ kind: 'digest', key: st.key, since: st.since, until: st.until }));
    const { results } = await db.prepare('SELECT endpoint, cats FROM push_subs ORDER BY endpoint LIMIT ? OFFSET ?').bind(PUSH_PER_STEP, st.push).all<{ endpoint: string; cats: string }>();
    const to = results.filter(r => pickFor(stories, JSON.parse(r.cats)).length).map(r => r.endpoint);
    st.sent.push += await sendPush(env, to);
    st.push += PUSH_PER_STEP;
  } else st.done = true;

  if (st.done) {
    await setSetting(db, 'digest_until', st.until);
    await db.prepare('INSERT INTO runs (started_at, trigger, fetched, candidates, published, cost_usd, log) VALUES (?, ?, 0, ?, ?, 0, ?)')
      .bind(nowIso(), 'digest', st.stories, st.sent.telegram + st.sent.push,
        st.stories
          ? `${st.key === 'am' ? 'Morning' : 'Evening'} digest: ${st.stories} stories since the last one; top ${PER_DIGEST} per subscriber.\nSent: ${st.sent.telegram} Telegram messages, ${st.sent.push} browsers.`
          : `${st.key === 'am' ? 'Morning' : 'Evening'} digest: no new stories since the last one, nothing sent.`)
      .run();
  }
  await setSetting(db, 'digest', JSON.stringify(st));
  return { active: true };
}
