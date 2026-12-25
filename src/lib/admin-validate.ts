// Checks and cleans what the admin page sends before it is saved.
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
type Obj = Record<string, unknown>;

/** Calendar events added in the admin: Armenian ones, or international ones in a news category. */
export const EVENT_CATS = ['armenia', 'drift', 'rally', 'f1', 'wec'] as const;

export function cleanEvent(raw: unknown, i: number) {
  const e = (raw || {}) as Obj;
  const n = (e.name || {}) as Obj;
  const ru = str(n.ru, 160);
  const name = { en: str(n.en, 160), hy: str(n.hy, 160), ...(ru ? { ru } : {}) };
  if (!name.en && !name.hy) throw new Error(`Event ${i + 1}: name is required`);
  if (!isDate(e.start)) throw new Error(`Event ${i + 1}: start date is required`);
  const end = isDate(e.end) ? e.end : e.start;
  if (end < e.start) throw new Error(`Event ${i + 1}: end date is before start date`);
  const link = str(e.link, 500);
  if (link && !/^https:\/\//.test(link)) throw new Error(`Event ${i + 1}: link must start with https://`);
  const note = str(e.note);
  const category = (EVENT_CATS as readonly string[]).includes(e.category as string) ? (e.category as (typeof EVENT_CATS)[number]) : 'armenia';
  return {
    id: str(e.id, 60) || `${category === 'armenia' ? 'am' : 'ev'}-${Date.now().toString(36)}-${i}`,
    category,
    series: str(e.series, 60),
    name,
    venue: str(e.venue, 120),
    location: str(e.location, 120),
    start: e.start,
    end,
    ...(link ? { link } : {}),
    ...(note ? { note } : {}),
  };
}

export const SOURCE_TYPES = ['rss', 'youtube', 'google-news', 'instagram', 'telegram', 'newsletter', 'website'] as const;
export const SOURCE_CATS = ['drift', 'rally', 'f1', 'wec', 'mixed'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
export type Source = { id: string; name: string; type: SourceType; address: string; category: (typeof SOURCE_CATS)[number]; lang: string; active: boolean; note?: string };

export function cleanSource(raw: unknown, i: number): Source {
  const x = (raw || {}) as Obj;
  const name = str(x.name, 100);
  if (!name) throw new Error(`Source ${i + 1}: name is required`);
  const type = (SOURCE_TYPES as readonly string[]).includes(x.type as string) ? (x.type as SourceType) : 'website';
  const address = str(x.address, 500).replace(/^@/, '');
  if (!address) throw new Error(`Source ${i + 1}: address is required`);
  if (['rss', 'youtube', 'website', 'newsletter'].includes(type) && !/^https:\/\//.test(address)) throw new Error(`Source ${i + 1}: address must start with https://`);
  const note = str(x.note);
  return {
    id: str(x.id, 60) || `src-${Date.now().toString(36)}-${i}`,
    name, type, address,
    category: (SOURCE_CATS as readonly string[]).includes(x.category as string) ? (x.category as Source['category']) : 'mixed',
    lang: str(x.lang, 10) || 'en',
    active: x.active !== false,
    ...(note ? { note } : {}),
  };
}

/** The feed URL the system reads for a source (Google News searches become a feed). */
const GOOGLE_NEWS_LOCALE: Record<string, string> = { en: 'hl=en-US&gl=US&ceid=US:en', ru: 'hl=ru&gl=RU&ceid=RU:ru', hy: 'hl=hy&gl=AM&ceid=AM:hy' };
export function feedUrl(type: string, address: string, lang = 'en') {
  if (type === 'google-news') return `https://news.google.com/rss/search?q=${encodeURIComponent(address)}&${GOOGLE_NEWS_LOCALE[lang] || GOOGLE_NEWS_LOCALE.en}`;
  return address;
}

// ---- Stories written by hand in the admin page ----
const NEWS_CATS = ['drift', 'rally', 'f1', 'wec'] as const;

/** YouTube or Instagram link → media shown on the story. */
export function mediaFromLink(link: string): { type: 'artwork' | 'youtube' | 'instagram'; id?: string; url?: string } {
  const yt = link.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return { type: 'youtube', id: yt[1] };
  const ig = link.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(p|reel)\/([\w-]+)/);
  if (ig) return { type: 'instagram', url: `https://www.instagram.com/${ig[1]}/${ig[2]}/` };
  return { type: 'artwork' };
}

export function cleanStory(raw: unknown) {
  const x = (raw || {}) as Obj;
  const t = (x.title || {}) as Obj, s = (x.summary || {}) as Obj;
  const title: { en: string; hy: string; ru?: string } = { en: str(t.en, 160), hy: str(t.hy, 160), ru: str(t.ru, 160) };
  const summary: { en: string; hy: string; ru?: string } = { en: str(s.en, 1200), hy: str(s.hy, 1200), ru: str(s.ru, 1200) };
  if (!title.en && !title.hy) throw new Error('Title is required (Armenian or English)');
  if (!summary.en && !summary.hy) throw new Error('Text is required (Armenian or English)');
  // One language only: show it in both versions of the site (Russian is translated on save when empty)
  if (!title.ru || !summary.ru) { delete title.ru; delete summary.ru; }
  if (!title.en) title.en = title.hy; if (!title.hy) title.hy = title.en;
  if (!summary.en) summary.en = summary.hy; if (!summary.hy) summary.hy = summary.en;
  const category = (NEWS_CATS as readonly string[]).includes(x.category as string) ? (x.category as (typeof NEWS_CATS)[number]) : null;
  if (!category) throw new Error('Choose a category');
  const sourceUrl = str(x.sourceUrl, 500);
  if (sourceUrl && !/^https:\/\//.test(sourceUrl)) throw new Error('Source link must start with https://');
  const mediaLink = str(x.mediaLink, 500);
  const media = mediaLink ? mediaFromLink(mediaLink) : { type: 'artwork' as const };
  if (mediaLink && media.type === 'artwork') throw new Error('Video/post link must be a YouTube video or an Instagram post');
  const date = typeof x.date === 'string' && !isNaN(Date.parse(x.date)) ? new Date(x.date).toISOString() : new Date().toISOString();
  return {
    id: str(x.id, 120),
    category, insider: x.insider === true, date, title, summary, media,
    source: sourceUrl ? { name: str(x.sourceName, 100) || new URL(sourceUrl).hostname.replace(/^www\./, ''), url: sourceUrl } : null,
  };
}
