// Data access. For now the data lives in JSON files in src/data;
// in production these functions will read from the Cloudflare database instead.
import newsFile from '@/data/news.json';
import calendarFile from '@/data/calendar.json';
import armeniaFile from '@/data/calendar-armenia.json';
import type { Locale } from './i18n';

export type Category = 'drift' | 'rally' | 'f1' | 'wec' | 'armenia';
export type Localized = { en: string; hy: string };

export type NewsItem = {
  id: string;
  category: Category;
  insider?: boolean;
  sample?: boolean;
  date: string;
  title: Localized;
  summary: Localized;
  source?: { name: string; url: string };
  media?: { type: 'artwork' | 'youtube' | 'instagram'; id?: string; url?: string };
};

export type Session = { name: string; start: string; end?: string; cancelled?: boolean };
export type CalendarEvent = {
  id: string;
  category: Category;
  series?: string;
  region?: string;
  name: string | Partial<Localized>;
  venue?: string | Partial<Localized>;
  location?: string | Partial<Localized>;
  start: string;
  end?: string;
  cancelled?: boolean;
  leagues?: string[];
  sessions?: Session[];
  note?: string | Partial<Localized>;
  link?: string;
  source?: string;
};

export const pick = (v: Partial<Localized> | string | undefined, lang: Locale) =>
  !v ? '' : typeof v === 'string' ? v : (v[lang] || v.en || v.hy || '');

export function getNews(): NewsItem[] {
  return ([...(newsFile as { items: NewsItem[] }).items]).sort((a, b) => b.date.localeCompare(a.date));
}
export function getNewsItem(id: string) {
  return getNews().find(n => n.id === id);
}

export function getCalendar() {
  const main = calendarFile as { updated?: string; events: CalendarEvent[] };
  const local = ((armeniaFile as { events: CalendarEvent[] }).events || []).map(e => ({ ...e, category: 'armenia' as const }));
  return { updated: main.updated ?? null, events: [...main.events, ...local] };
}
