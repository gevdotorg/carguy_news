import type { NextRequest } from 'next/server';
import { canWrite } from '@/lib/admin-store';

// Checks whether a feed works (admin "Test" button). Public https addresses only.
async function testFeed(target: string) {
  let u: URL;
  try { u = new URL(target); } catch { throw new Error('Not a valid URL'); }
  if (u.protocol !== 'https:') throw new Error('Only https:// addresses can be tested');
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[)/i.test(u.hostname) || !u.hostname.includes('.')) {
    throw new Error('Private addresses are not allowed');
  }
  const res = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (feed check)' }, signal: AbortSignal.timeout(12000), cache: 'no-store' });
  const text = (await res.text()).slice(0, 3_000_000);
  const items = (text.match(/<item[\s>]|<entry[\s>]/g) || []).length;
  const dates = [...text.matchAll(/<(?:pubDate|published|updated)>([^<]+)</g)].map(m => new Date(m[1])).filter(d => !isNaN(+d));
  const latest = dates.length ? new Date(Math.max(...dates.map(Number))).toISOString() : null;
  const title = (text.match(/<title>(?:<!\[CDATA\[)?([^<\]]{1,120})/) || [])[1] || '';
  return { ok: res.ok && items > 0, status: res.status, items, latest, title: title.trim() };
}

export async function GET(req: NextRequest) {
  if (!canWrite()) return Response.json({ ok: false, error: 'Not available here yet' }, { status: 403 });
  const url = req.nextUrl.searchParams.get('url') || '';
  return Response.json(await testFeed(url).catch(err => ({ ok: false, error: (err as Error).message })));
}
