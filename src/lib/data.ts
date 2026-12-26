// Data for the pages. News and admin-added events (Armenian and international) come from the database;
// the international calendar is a file refreshed with `npm run calendar`.
import 'server-only';
import sampleFile from '@/data/news.json';
import calendarFile from '@/data/calendar.json';
import { getEnv } from '@/server/next';
import { countNews, getStory, listEvents, listNews, relatedNews } from '@/server/db';
import type { CalendarEvent, Localized, NewsItem } from './types';
import type { Locale } from './i18n';

export type { Category, CalendarEvent, Localized, NewsItem, Session } from './types';

export const pick = (v: Partial<Localized> | string | undefined, lang: Locale) =>
  !v ? '' : typeof v === 'string' ? v : (v[lang] || v.en || v.hy || '');

const samples = () => ([...(sampleFile as { items: NewsItem[] }).items]).sort((a, b) => b.date.localeCompare(a.date));

/** Latest stories. Until the first real story is published, the sample stories are shown. */
export async function getNews(limit = 60): Promise<NewsItem[]> {
  const items = await listNews((await getEnv()).DB, { limit });
  return items.length ? items : samples().slice(0, limit);
}

export const NEWS_PER_PAGE = 12;

/** One page of the news list, optionally one category. page starts at 1. */
export async function getNewsPage(page: number, category?: string) {
  const db = (await getEnv()).DB;
  const opts = { category, limit: NEWS_PER_PAGE, offset: (page - 1) * NEWS_PER_PAGE };
  const [items, total] = await Promise.all([listNews(db, opts), countNews(db, { category })]);
  if (!total && !(await countNews(db))) {
    const all = samples().filter(n => !category || n.category === category);
    return { items: all.slice(opts.offset, opts.offset + NEWS_PER_PAGE), pages: Math.max(1, Math.ceil(all.length / NEWS_PER_PAGE)) };
  }
  return { items, pages: Math.max(1, Math.ceil(total / NEWS_PER_PAGE)) };
}

export async function getNewsItem(id: string) {
  if (id.startsWith('sample-')) return samples().find(n => n.id === id) ?? null;
  return getStory((await getEnv()).DB, id);
}

export async function getRelated(item: NewsItem) {
  if (item.sample) return samples().filter(n => n.id !== item.id && n.category === item.category).slice(0, 3);
  return relatedNews((await getEnv()).DB, item);
}

export async function getCalendar() {
  const main = calendarFile as { updated?: string; events: CalendarEvent[] };
  // Events added in the admin: Armenian, or international with their own category
  const local = (await listEvents((await getEnv()).DB)).map(e => ({ ...e, category: e.category || 'armenia' }));
  return { updated: main.updated ?? null, events: [...main.events, ...local] };
}
