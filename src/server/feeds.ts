// Reads RSS / Atom feeds (websites, YouTube channels, Google News searches) into a simple list.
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

// A small text scanner instead of a full XML parser: about 1 ms for all feeds,
// which keeps the job inside the Cloudflare free plan's CPU limit.
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
export const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });

/** Plain text of an XML value: CDATA unwrapped, entities decoded, HTML tags removed. */
const text = (raw: string | undefined): string => {
  if (!raw) return '';
  let s = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, c: string) => c.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
  s = decode(s);              // entity-encoded HTML becomes real tags…
  s = s.replace(/<[^>]*>/g, ' '); // …which are removed here
  return decode(s).replace(/\s+/g, ' ').trim();
};

const esc = (t: string) => t.replace(/[:.]/g, '\\$&');
const tag = (block: string, name: string) => block.match(new RegExp(`<${esc(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc(name)}>`, 'i'))?.[1];
const attr = (el: string, name: string) => el.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1];

const OLD_HOSTS: Record<string, string> = { 'vdrifte.ru': 'rdsgp.com', 'www.vdrifte.ru': 'rdsgp.com' };

/** Same story, same link: drop tracking parameters so duplicates match. */
export function cleanUrl(raw: string) {
  try {
    const u = new URL(decode(raw.trim()));
    u.hash = '';
    // Old addresses that only redirect to the official site
    if (OLD_HOSTS[u.hostname]) { u.protocol = 'https:'; u.hostname = OLD_HOSTS[u.hostname]; }
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_|ref$|cmpid)/i.test(k)) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return '';
  }
}

const iso = (v: string | undefined) => {
  const d = new Date(text(v));
  return isNaN(+d) ? '' : d.toISOString();
};

const MAX_ITEMS_PER_FEED = 60;

export function parseFeed(xml: string, src: Source): FeedItem[] {
  const base = { sourceId: src.id, sourceName: src.name, sourceCategory: src.category };
  const out: FeedItem[] = [];
  let count = 0;

  // RSS 2.0 (websites, Google News)
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    if (++count > MAX_ITEMS_PER_FEED) break;
    const it = m[0];
    let title = text(tag(it, 'title'));
    let sourceName = src.name;
    if (src.type === 'google-news') {
      // Google News: "Headline - Publisher", and the publisher in <source>
      const pub = text(tag(it, 'source'));
      if (pub) {
        sourceName = pub;
        if (title.endsWith(` - ${pub}`)) title = title.slice(0, -(pub.length + 3));
      }
    }
    const url = cleanUrl(text(tag(it, 'link')) || text(tag(it, 'guid')));
    if (!url || !title) continue;
    out.push({
      ...base, sourceName, url, title,
      snippet: src.type === 'google-news' ? '' : text(tag(it, 'description') || tag(it, 'content:encoded')).slice(0, 600),
      date: iso(tag(it, 'pubDate') || tag(it, 'dc:date')),
    });
  }

  // Atom (YouTube and some websites)
  for (const m of xml.matchAll(/<entry[\s>][\s\S]*?<\/entry>/gi)) {
    if (++count > MAX_ITEMS_PER_FEED) break;
    const e = m[0];
    const links = [...e.matchAll(/<link\b[^>]*>/gi)].map(l => l[0]);
    const link = links.find(l => !attr(l, 'rel') || attr(l, 'rel') === 'alternate') || links[0] || '';
    const url = cleanUrl(attr(link, 'href') || '');
    const title = text(tag(e, 'title'));
    if (!url || !title) continue;
    const yt = text(tag(e, 'yt:videoId'));
    out.push({
      ...base, url, title,
      snippet: text(tag(e, 'media:description') || tag(e, 'summary') || tag(e, 'content')).slice(0, 600),
      date: iso(tag(e, 'published') || tag(e, 'updated')),
      ...(yt ? { youtubeId: yt } : {}),
    });
  }
  return out;
}

/**
 * Many sites have a feed next to their normal pages, announced in the page's <head>.
 * Returns the best feed link of an HTML page (a category feed before the site feed; never comments).
 */
export function discoverFeed(html: string, pageUrl: string): string | null {
  if (!/<html[\s>]/i.test(html.slice(0, 5000))) return null;
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => m[0])
    .filter(l => /rel\s*=\s*["']?alternate/i.test(l) && /application\/(rss|atom)\+xml/i.test(l))
    .map(l => ({ href: attr(l, 'href') || '', title: decode(attr(l, 'title') || '') }))
    .filter(l => l.href && !/comment/i.test(l.href + l.title));
  if (!links.length) return null;
  const path = new URL(pageUrl).pathname.replace(/\/$/, '');
  const best = links.find(l => path && path !== '' && new URL(l.href, pageUrl).pathname.startsWith(path)) || links[0];
  try { return new URL(best.href, pageUrl).toString(); } catch { return null; }
}

// ---- News searches (the "google-news" source type) ----
// Google News blocks most requests from cloud servers with an automated-traffic check, so the search
// runs on Bing News (one request per term, as Bing's feed doesn't support OR) and Google is only a bonus.
const BING_LOCALE: Record<string, string> = { en: '&setlang=en-US&cc=us', ru: '&setlang=ru&cc=ru', hy: '&setlang=hy&cc=am' };
const UA = 'Mozilla/5.0 (compatible; TheCarGuyNews/1.0; +https://carguy.gevorggasparyan.dev)';

/** '"A" OR "B" OR C d' → ['"A"', '"B"', 'C d'] (OR outside quotes only). */
export function searchTerms(q: string) {
  const out: string[] = [];
  let cur = '', quoted = false;
  const parts = q.split(/(")/);
  for (const part of parts) {
    if (part === '"') { quoted = !quoted; cur += part; continue; }
    if (quoted) { cur += part; continue; }
    const bits = part.split(/\s+OR\s+/);
    cur += bits[0];
    for (const b of bits.slice(1)) { out.push(cur.trim()); cur = b; }
  }
  out.push(cur.trim());
  return out.filter(Boolean).slice(0, 6);
}

function parseBing(xml: string, src: Source): FeedItem[] {
  const out: FeedItem[] = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const it = m[0];
    let link = text(tag(it, 'link'));
    try { link = new URL(link).searchParams.get('url') || link; } catch { /* keep as is */ }
    const url = cleanUrl(link);
    const title = text(tag(it, 'title'));
    if (!url || !title) continue;
    out.push({
      sourceId: src.id, sourceName: text(tag(it, 'News:Source')) || src.name, sourceCategory: src.category,
      url, title, snippet: text(tag(it, 'description')).slice(0, 600), date: iso(tag(it, 'pubDate')),
    });
  }
  return out;
}

async function readNewsSearch(src: Source): Promise<FeedItem[]> {
  const terms = searchTerms(src.address);
  const bing = await Promise.allSettled(terms.map(async t => {
    const res = await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(t)}&format=rss${BING_LOCALE[src.lang] || ''}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`Bing HTTP ${res.status}`);
    return parseBing(await res.text(), src);
  }));
  // Bonus: Google News, one try, silently skipped when Google blocks the request
  const google = await fetch(feedUrl(src.type, src.address, src.lang), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) })
    .then(async r => (r.ok ? parseFeed(await r.text(), src) : []))
    .catch(() => [] as FeedItem[]);
  const items = [...bing.flatMap(r => (r.status === 'fulfilled' ? r.value : [])), ...google];
  if (!items.length) {
    const err = bing.find(r => r.status === 'rejected') as PromiseRejectedResult | undefined;
    throw new Error(err ? String(err.reason?.message || err.reason) : 'no news found for this search');
  }
  const seen = new Set<string>();
  return items.filter(x => !seen.has(x.url) && (seen.add(x.url), true));
}

export async function readSource(src: Source): Promise<FeedItem[]> {
  if (src.type === 'google-news') return readNewsSearch(src);
  const get = () => fetch(feedUrl(src.type, src.address, src.lang), {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TheCarGuyNews/1.0; +https://carguy.gevorggasparyan.dev)', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' },
    signal: AbortSignal.timeout(15000),
  });
  let res = await get();
  // "Busy" answers (e.g. Google News from shared Cloudflare addresses): one retry after a short pause
  if (res.status === 429 || res.status === 503) {
    await new Promise(ok => setTimeout(ok, 2500 + Math.random() * 2500));
    res = await get();
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = (await res.text()).slice(0, 4_000_000);
  let items = parseFeed(xml, src);
  // A normal page instead of a feed: follow the feed link it announces
  const found = items.length ? null : discoverFeed(xml, res.url || feedUrl(src.type, src.address, src.lang));
  if (found) {
    const again = await fetch(found, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TheCarGuyNews/1.0; +https://carguy.gevorggasparyan.dev)' }, signal: AbortSignal.timeout(15000) });
    if (again.ok) items = parseFeed((await again.text()).slice(0, 4_000_000), src);
  }
  if (!items.length) throw new Error('no feed items found');
  return items;
}
