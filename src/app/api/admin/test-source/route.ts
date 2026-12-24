import type { NextRequest } from 'next/server';
import { guardAdmin } from '@/server/next';
import { decode, discoverFeed, readSource } from '@/server/feeds';
import type { Source } from '@/lib/admin-validate';

// Checks whether a feed works (admin "Test" button). Public https addresses only.
async function testFeed(target: string): Promise<{ ok: boolean; status?: number; items?: number; latest?: string | null; title?: string; feed?: string }> {
  let u: URL;
  try { u = new URL(target); } catch { throw new Error('Not a valid URL'); }
  if (u.protocol !== 'https:') throw new Error('Only https:// addresses can be tested');
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[)/i.test(u.hostname) || !u.hostname.includes('.')) {
    throw new Error('Private addresses are not allowed');
  }
  const res = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (feed check)' }, signal: AbortSignal.timeout(12000), cache: 'no-store' });
  const text = (await res.text()).slice(0, 3_000_000);
  // A normal page: test the feed it announces instead, and tell the admin page its address
  if (!/<item[\s>]|<entry[\s>]/.test(text)) {
    const feed = discoverFeed(text, res.url || u.toString());
    if (feed && feed !== u.toString()) return { ...(await testFeed(feed)), feed };
  }
  const items = (text.match(/<item[\s>]|<entry[\s>]/g) || []).length;
  const dates = [...text.matchAll(/<(?:pubDate|published|updated)>([^<]+)</g)].map(m => new Date(m[1])).filter(d => !isNaN(+d));
  const latest = dates.length ? new Date(Math.max(...dates.map(Number))).toISOString() : null;
  const title = (text.match(/<title>(?:<!\[CDATA\[)?([^<\]]{1,120})/) || [])[1] || '';
  return { ok: res.ok && items > 0, status: res.status, items, latest, title: decode(title).trim() };
}

export async function GET(req: NextRequest) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const q = req.nextUrl.searchParams;
  // News searches: run the same search the news job runs (Bing News + Google News)
  if (q.get('type') === 'google-news') {
    const src = { id: 'test', name: 'test', type: 'google-news', address: q.get('address') || '', category: 'mixed', lang: q.get('lang') || 'en', active: true } as Source;
    try {
      const items = await readSource(src);
      const latest = items.map(i => i.date).filter(Boolean).sort().pop() || null;
      return Response.json({ ok: true, status: 200, items: items.length, latest, title: items[0]?.title || '' });
    } catch (err) {
      return Response.json({ ok: false, error: (err as Error).message });
    }
  }
  const url = q.get('url') || '';
  return Response.json(await testFeed(url).catch(err => ({ ok: false, error: (err as Error).message })));
}
