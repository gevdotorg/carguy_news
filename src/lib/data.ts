// Data for the pages. News and admin-added events (Armenian and international) come from the database;
// the international calendar is a file refreshed with `npm run calendar`.
import 'server-only';
import sampleFile from '@/data/news.json';
import calendarFile from '@/data/calendar.json';
import { getEnv } from '@/server/next';
import { getStory, listEvents, listNews, relatedNews } from '@/server/db';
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
