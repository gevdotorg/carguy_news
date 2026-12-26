// Database access (Cloudflare D1). Plain functions so both the site and the news job can use them.
import type { CalendarEvent, NewsItem, NewsCategory } from '../lib/types';
import type { Source } from '../lib/admin-validate';
import { nowIso } from './env';

type NewsRow = {
  id: string; category: string; insider: number; date: string;
  title_en: string; title_hy: string; summary_en: string; summary_hy: string; title_ru?: string | null; summary_ru?: string | null;
  source_name: string | null; source_url: string | null; media: string | null; status: string; review?: string | null; importance?: number;
};

const toItem = (r: NewsRow): NewsItem => ({
  id: r.id,
  category: r.category as NewsItem['category'],
  insider: !!r.insider,
  hidden: r.status !== 'published',
  date: r.date,
  title: { en: r.title_en, hy: r.title_hy, ...(r.title_ru ? { ru: r.title_ru } : {}) },
  summary: { en: r.summary_en, hy: r.summary_hy, ...(r.summary_ru ? { ru: r.summary_ru } : {}) },
  source: r.source_url ? { name: r.source_name || '', url: r.source_url } : null,
  media: r.media ? JSON.parse(r.media) : { type: 'artwork' },
  ...(r.review ? { review: JSON.parse(r.review) } : {}),
  ...(r.importance ? { importance: r.importance } : {}),
});

type ListOpts = { limit?: number; offset?: number; withHidden?: boolean; category?: string };
const listWhere = (o: ListOpts) =>
  `${o.withHidden ? "status IN ('published', 'hidden')" : "status = 'published'"}${o.category ? ' AND category = ?' : ''}`;

export async function listNews(db: D1Database, opts: ListOpts = {}) {
  const { results } = await db
    .prepare(`SELECT * FROM news WHERE ${listWhere(opts)} ORDER BY date DESC LIMIT ? OFFSET ?`)
    .bind(...(opts.category ? [opts.category] : []), opts.limit ?? 60, opts.offset ?? 0)
    .all<NewsRow>();
  return results.map(toItem);
}

/** How many stories match (for page numbers). */
export async function countNews(db: D1Database, opts: ListOpts = {}) {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM news WHERE ${listWhere(opts)}`)
    .bind(...(opts.category ? [opts.category] : []))
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function getStory(db: D1Database, id: string) {
  const r = await db.prepare("SELECT * FROM news WHERE id = ? AND status = 'published'").bind(id).first<NewsRow>();
  return r ? toItem(r) : null;
}

export async function relatedNews(db: D1Database, item: NewsItem, limit = 3) {
  const { results } = await db
    .prepare("SELECT * FROM news WHERE status = 'published' AND category = ? AND id != ? ORDER BY date DESC LIMIT ?")
    .bind(item.category, item.id, limit)
    .all<NewsRow>();
  return results.map(toItem);
}

/** Adds a story from the news job: published, or held for review when it may repeat an earlier one. */
export function insertStory(db: D1Database, s: NewsItem) {
  return db
    .prepare(`INSERT OR IGNORE INTO news (id, category, insider, date, title_en, title_hy, summary_en, summary_hy, title_ru, summary_ru, source_name, source_url, media, status, created_at, review, importance)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(s.id, s.category, s.insider ? 1 : 0, s.date, s.title.en, s.title.hy, s.summary.en, s.summary.hy, s.title.ru || null, s.summary.ru || null,
      s.source?.name ?? null, s.source?.url ?? null, s.media ? JSON.stringify(s.media) : null,
      s.review ? 'review' : 'published', nowIso(), s.review ? JSON.stringify(s.review) : null, s.importance ?? 3);
}

/** Possible duplicates waiting for a decision, and how many were decided each way (temporary). */
export async function reviewQueue(db: D1Database) {
  const [{ results }, stats] = await Promise.all([
    db.prepare("SELECT * FROM news WHERE status = 'review' ORDER BY date DESC LIMIT 50").all<NewsRow>(),
    db.prepare(`SELECT json_extract(review, '$.decision') AS decision, COUNT(*) AS n FROM news
                WHERE review IS NOT NULL AND json_extract(review, '$.decision') IS NOT NULL GROUP BY decision`).all<{ decision: string; n: number }>(),
  ]);
  return { items: results.map(toItem), decided: Object.fromEntries(stats.results.map(r => [r.decision, r.n])) as Record<string, number> };
}

export async function decideReview(db: D1Database, id: string, decision: 'published' | 'rejected') {
  const r = await db.prepare("SELECT review FROM news WHERE id = ? AND status = 'review'").bind(id).first<{ review: string }>();
  if (!r) return false;
  const review = { ...JSON.parse(r.review || '{}'), decision, decided_at: nowIso() };
  await db.prepare('UPDATE news SET status = ?, review = ? WHERE id = ?').bind(decision, JSON.stringify(review), id).run();
  return true;
}

/** Creates or updates a story (admin page). */
export function saveStory(db: D1Database, s: NewsItem) {
  return db
    .prepare(`INSERT INTO news (id, category, insider, date, title_en, title_hy, summary_en, summary_hy, title_ru, summary_ru, source_name, source_url, media, status, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)
              ON CONFLICT (id) DO UPDATE SET category = excluded.category, insider = excluded.insider, date = excluded.date,
                title_en = excluded.title_en, title_hy = excluded.title_hy, summary_en = excluded.summary_en, summary_hy = excluded.summary_hy,
                title_ru = excluded.title_ru, summary_ru = excluded.summary_ru,
                source_name = excluded.source_name, source_url = excluded.source_url, media = excluded.media`)
    .bind(s.id, s.category, s.insider ? 1 : 0, s.date, s.title.en, s.title.hy, s.summary.en, s.summary.hy, s.title.ru || null, s.summary.ru || null,
      s.source?.name ?? null, s.source?.url ?? null, JSON.stringify(s.media || { type: 'artwork' }), nowIso())
    .run();
}

export const setStoryStatus = (db: D1Database, id: string, status: 'published' | 'hidden') =>
  db.prepare('UPDATE news SET status = ? WHERE id = ?').bind(status, id).run();
/** Stories without Russian yet (written before Russian was added, or whose translation failed). */
export async function missingRussian(db: D1Database, limit = 15) {
  const { results } = await db.prepare("SELECT * FROM news WHERE (title_ru IS NULL OR title_ru = '') AND status IN ('published', 'hidden', 'review') ORDER BY date DESC LIMIT ?")
    .bind(limit).all<NewsRow>();
  return results.map(toItem);
}
export const setRussian = (db: D1Database, id: string, title: string, summary: string) =>
  db.prepare('UPDATE news SET title_ru = ?, summary_ru = ? WHERE id = ?').bind(title, summary, id);

export const deleteStory = (db: D1Database, id: string) => db.prepare('DELETE FROM news WHERE id = ?').bind(id).run();

/** Stories of the last few days, so the AI does not write the same news twice. */
export async function recentTitles(db: D1Database, hours = 96) {
  const since = new Date(Date.now() - hours * 3600e3).toISOString();
  const { results } = await db
    .prepare('SELECT id, category, title_en, summary_en FROM news WHERE date >= ? ORDER BY date DESC LIMIT 80')
    .bind(since)
    .all<{ id: string; category: NewsCategory; title_en: string; summary_en: string }>();
  return results;
}

// ---- Sources ----
export async function listSources(db: D1Database): Promise<Source[]> {
  const { results } = await db.prepare('SELECT id, data FROM sources ORDER BY sort').all<{ id: string; data: string }>();
  return results.map(r => ({ id: r.id, ...JSON.parse(r.data) }));
}
export async function replaceSources(db: D1Database, sources: Source[]) {
  await db.batch([
    db.prepare('DELETE FROM sources'),
    ...sources.map(({ id, ...data }, i) => db.prepare('INSERT INTO sources (id, sort, data) VALUES (?, ?, ?)').bind(id, i, JSON.stringify(data))),
  ]);
}
export type SourceStatus = { id: string; checked_at: string; ok: number; items: number; error: string | null };
export async function sourceStatus(db: D1Database) {
  const { results } = await db.prepare('SELECT * FROM source_status').all<SourceStatus>();
  return Object.fromEntries(results.map(r => [r.id, r]));
}

// ---- Armenian events ----
export async function listEvents(db: D1Database): Promise<CalendarEvent[]> {
  const { results } = await db.prepare('SELECT data FROM events ORDER BY start').all<{ data: string }>();
  return results.map(r => JSON.parse(r.data));
}
export async function replaceEvents(db: D1Database, events: CalendarEvent[]) {
  await db.batch([
    db.prepare('DELETE FROM events'),
    ...events.map(e => db.prepare('INSERT INTO events (id, start, data) VALUES (?, ?, ?)').bind(e.id, e.start, JSON.stringify(e))),
  ]);
}

// ---- Settings ----
export async function getSetting(db: D1Database, key: string) {
  return (await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>())?.value ?? null;
}
export const setSetting = (db: D1Database, key: string, value: string) =>
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(key, value).run();
