// Checks and cleans what the admin page sends before it is saved.
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
type Obj = Record<string, unknown>;

export function cleanEvent(raw: unknown, i: number) {
  const e = (raw || {}) as Obj;
  const n = (e.name || {}) as Obj;
  const name = { en: str(n.en, 160), hy: str(n.hy, 160) };
  if (!name.en && !name.hy) throw new Error(`Event ${i + 1}: name is required`);
  if (!isDate(e.start)) throw new Error(`Event ${i + 1}: start date is required`);
  const end = isDate(e.end) ? e.end : e.start;
  if (end < e.start) throw new Error(`Event ${i + 1}: end date is before start date`);
  const link = str(e.link, 500);
  if (link && !/^https:\/\//.test(link)) throw new Error(`Event ${i + 1}: link must start with https://`);
  const note = str(e.note);
  return {
    id: str(e.id, 60) || `am-${Date.now().toString(36)}-${i}`,
    category: 'armenia' as const,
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
export function feedUrl(type: string, address: string) {
  if (type === 'google-news') return `https://news.google.com/rss/search?q=${encodeURIComponent(address)}&hl=en-US&gl=US&ceid=US:en`;
  return address;
}
