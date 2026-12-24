// Browser notifications (Web Push). The push itself carries no data: the browser then asks
// /api/push/latest what to show, so no message encryption is needed.
import { NEWS_CATS, type NewsCategory, type NewsItem } from '../lib/types';
import { nowIso, siteUrl, type Env } from './env';

// Only the browsers' own push services (so this can't be used to send requests elsewhere)
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com|wns2-.*\.notify\.windows\.com)$/;
export function validEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}

const b64u = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

let keyCache: CryptoKey | null = null;
async function signingKey(env: Env) {
  if (keyCache) return keyCache;
  const pub = fromB64u(env.VAPID_PUBLIC_KEY);
  const jwk = { kty: 'EC', crv: 'P-256', d: env.VAPID_PRIVATE_KEY, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true };
  keyCache = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return keyCache;
}

async function vapidAuth(env: Env, endpoint: string) {
  const enc = (o: object) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: siteUrl(env) })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await signingKey(env), new TextEncoder().encode(unsigned));
  return `vapid t=${unsigned}.${b64u(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

export const pushReady = (env: Env) => !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

/** Sends a "new story" signal to every browser subscribed to the stories' categories. */
export async function pushStories(env: Env, stories: NewsItem[], slice = { offset: 0, limit: 1e6 }) {
  if (!pushReady(env) || !stories.length) return 0;
  const cats = new Set(stories.map(s => s.category));
  const { results } = await env.DB.prepare('SELECT endpoint, cats FROM push_subs ORDER BY endpoint LIMIT ? OFFSET ?').bind(slice.limit, slice.offset).all<{ endpoint: string; cats: string }>();
  let sent = 0;
  await Promise.all(results
    .filter(r => (JSON.parse(r.cats) as string[]).some(c => cats.has(c as NewsCategory)))
    .map(async r => {
      const res = await fetch(r.endpoint, {
        method: 'POST',
        headers: { Authorization: await vapidAuth(env, r.endpoint), TTL: '43200', Urgency: 'normal', 'Content-Length': '0' },
      }).catch(() => null);
      if (res && (res.status === 404 || res.status === 410)) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(r.endpoint).run();
      else if (res?.ok) sent++;
    }));
  return sent;
}

export function saveSubscription(db: D1Database, endpoint: string, lang: string, cats: unknown) {
  const list = Array.isArray(cats) ? NEWS_CATS.filter(c => cats.includes(c)) : NEWS_CATS;
  return db.prepare(`INSERT INTO push_subs (endpoint, lang, cats, created_at) VALUES (?, ?, ?, ?)
                     ON CONFLICT (endpoint) DO UPDATE SET lang = excluded.lang, cats = excluded.cats`)
    .bind(endpoint, lang === 'en' ? 'en' : 'hy', JSON.stringify(list.length ? list : NEWS_CATS), nowIso()).run();
}

/** What a browser shows when it gets a push: the newest story in its categories. */
export async function latestFor(env: Env, endpoint: string) {
  const sub = await env.DB.prepare('SELECT lang, cats FROM push_subs WHERE endpoint = ?').bind(endpoint).first<{ lang: 'hy' | 'en'; cats: string }>();
  const lang = sub?.lang || 'hy';
  const cats: string[] = sub ? JSON.parse(sub.cats) : NEWS_CATS;
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  const r = await env.DB.prepare(`SELECT id, title_en, title_hy, summary_en, summary_hy FROM news
      WHERE status = 'published' AND date >= ? AND category IN (${cats.map(() => '?').join(',')}) ORDER BY created_at DESC LIMIT 1`)
    .bind(since, ...cats).first<Record<string, string>>();
  if (!r) return { title: 'The Car Guy', body: lang === 'hy' ? 'Նոր նորություններ կայքում' : 'New stories on the site', url: `/${lang}/news` };
  return { title: r[`title_${lang}`], body: r[`summary_${lang}`], url: `/${lang}/news/${r.id}`, tag: r.id };
}
