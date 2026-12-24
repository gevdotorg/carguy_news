// Database access (Cloudflare D1). Plain functions so both the site and the news job can use them.
import type { CalendarEvent, NewsItem, NewsCategory } from '../lib/types';
import type { Source } from '../lib/admin-validate';
import { nowIso } from './env';

type NewsRow = {
  id: string; category: string; insider: number; date: string;
  title_en: string; title_hy: string; summary_en: string; summary_hy: string;
  source_name: string | null; source_url: string | null; media: string | null; status: string;
};

const toItem = (r: NewsRow): NewsItem => ({
  id: r.id,
  category: r.category as NewsItem['category'],
  insider: !!r.insider,
  hidden: r.status !== 'published',
  date: r.date,
  title: { en: r.title_en, hy: r.title_hy },
  summary: { en: r.summary_en, hy: r.summary_hy },
  source: r.source_url ? { name: r.source_name || '', url: r.source_url } : null,
  media: r.media ? JSON.parse(r.media) : { type: 'artwork' },
});

export async function listNews(db: D1Database, opts: { limit?: number; withHidden?: boolean } = {}) {
  const { results } = await db
    .prepare(`SELECT * FROM news ${opts.withHidden ? '' : "WHERE status = 'published'"} ORDER BY date DESC LIMIT ?`)
    .bind(opts.limit ?? 60)
    .all<NewsRow>();
  return results.map(toItem);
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

export function insertStory(db: D1Database, s: NewsItem) {
  return db
    .prepare(`INSERT OR IGNORE INTO news (id, category, insider, date, title_en, title_hy, summary_en, summary_hy, source_name, source_url, media, status, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)`)
    .bind(s.id, s.category, s.insider ? 1 : 0, s.date, s.title.en, s.title.hy, s.summary.en, s.summary.hy,
      s.source?.name ?? null, s.source?.url ?? null, s.media ? JSON.stringify(s.media) : null, nowIso());
}

/** Creates or updates a story (admin page). */
export function saveStory(db: D1Database, s: NewsItem) {
  return db
    .prepare(`INSERT INTO news (id, category, insider, date, title_en, title_hy, summary_en, summary_hy, source_name, source_url, media, status, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)
              ON CONFLICT (id) DO UPDATE SET category = excluded.category, insider = excluded.insider, date = excluded.date,
                title_en = excluded.title_en, title_hy = excluded.title_hy, summary_en = excluded.summary_en, summary_hy = excluded.summary_hy,
                source_name = excluded.source_name, source_url = excluded.source_url, media = excluded.media`)
    .bind(s.id, s.category, s.insider ? 1 : 0, s.date, s.title.en, s.title.hy, s.summary.en, s.summary.hy,
      s.source?.name ?? null, s.source?.url ?? null, JSON.stringify(s.media || { type: 'artwork' }), nowIso())
    .run();
}

export const setStoryStatus = (db: D1Database, id: string, status: 'published' | 'hidden') =>
  db.prepare('UPDATE news SET status = ? WHERE id = ?').bind(status, id).run();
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
