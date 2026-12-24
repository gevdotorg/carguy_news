// Reads RSS / Atom feeds (websites, YouTube channels, Google News searches) into a simple list.
import { XMLParser } from 'fast-xml-parser';
import { feedUrl, type Source } from '../lib/admin-validate';

export type FeedItem = {
  url: string;
  title: string;
  snippet: string;
  date: string; // ISO
  sourceId: string;
  sourceName: string;
  sourceCategory: string;
  youtubeId?: string;
};

export const READABLE_TYPES = ['rss', 'youtube', 'google-news'];

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  textNodeName: '#text',
  htmlEntities: true,
  processEntities: true,
});

const list = <T>(v: T | T[] | undefined): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

const text = (v: unknown): string => {
  if (v === undefined || v === null) return '';
  if (typeof v === 'object') return text((v as Record<string, unknown>)['#text']);
  return String(v)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

/** Same story, same link: drop tracking parameters so duplicates match. */
export function cleanUrl(raw: string) {
  try {
    const u = new URL(raw.trim());
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_|ref$|cmpid)/i.test(k)) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return '';
  }
}

const iso = (v: unknown) => {
  const d = new Date(text(v));
  return isNaN(+d) ? '' : d.toISOString();
};

export function parseFeed(xml: string, src: Source): FeedItem[] {
  const doc = parser.parse(xml);
  const base = { sourceId: src.id, sourceName: src.name, sourceCategory: src.category };
  const out: FeedItem[] = [];

  // RSS 2.0 (websites, Google News)
  for (const it of list(doc?.rss?.channel?.item)) {
    let title = text(it.title);
    let sourceName = src.name;
    if (src.type === 'google-news') {
      // Google News: "Headline - Publisher", and the publisher in <source>
      const pub = text(it.source);
      if (pub) {
        sourceName = pub;
        if (title.endsWith(` - ${pub}`)) title = title.slice(0, -(pub.length + 3));
      }
    }
    const url = cleanUrl(text(it.link) || text(it.guid));
    if (!url || !title) continue;
    out.push({
      ...base, sourceName, url, title,
      snippet: src.type === 'google-news' ? '' : text(it.description || it['content:encoded']).slice(0, 600),
      date: iso(it.pubDate || it['dc:date']),
    });
  }

  // Atom (YouTube and some websites)
  for (const e of list(doc?.feed?.entry)) {
    const links = list(e.link) as Array<Record<string, string>>;
    const href = (links.find(l => !l['@rel'] || l['@rel'] === 'alternate') || links[0])?.['@href'] || '';
    const url = cleanUrl(href);
    const title = text(e.title);
    if (!url || !title) continue;
    const yt = text(e['yt:videoId']);
    out.push({
      ...base, url, title,
      snippet: text(e['media:group']?.['media:description'] || e.summary || e.content).slice(0, 600),
      date: iso(e.published || e.updated),
      ...(yt ? { youtubeId: yt } : {}),
    });
  }
  return out;
}

export async function readSource(src: Source): Promise<FeedItem[]> {
  const res = await fetch(feedUrl(src.type, src.address), {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TheCarGuyNews/1.0; +https://carguy.gevorggasparyan.dev)', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = (await res.text()).slice(0, 4_000_000);
  const items = parseFeed(xml, src);
  if (!items.length) throw new Error('no feed items found');
  return items;
}
