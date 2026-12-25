// Browser notifications (Web Push). The push itself carries no data: the browser then asks
// /api/push/latest what to show, so no message encryption is needed.
import { NEWS_CATS, type NewsCategory, type NewsItem } from '../lib/types';
import { getSetting, setSetting } from './db';
import { digestStories, pickFor } from './digest';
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
/** Sends an (empty) push to each endpoint; the browser then asks /api/push what to show. Returns how many arrived. */
export async function sendPush(env: Env, endpoints: string[]) {
  if (!pushReady(env) || !endpoints.length) return 0;
  let sent = 0;
  await Promise.all(endpoints.map(async endpoint => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: await vapidAuth(env, endpoint), TTL: '43200', Urgency: 'normal', 'Content-Length': '0' },
    }).catch(() => null);
    if (res && (res.status === 404 || res.status === 410)) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run();
    else if (res?.ok) sent++;
  }));
  return sent;
}

/** Sends stories right away (breaking news, or a story added by hand) to browsers subscribed to their categories. */
export async function pushStories(env: Env, stories: NewsItem[], slice = { offset: 0, limit: 1e6 }) {
  if (!pushReady(env) || !stories.length) return 0;
  const cats = new Set(stories.map(s => s.category));
  if (slice.offset === 0) await setSetting(env.DB, 'last_push', JSON.stringify({ kind: 'story', ids: stories.map(s => s.id) }));
  const { results } = await env.DB.prepare('SELECT endpoint, cats FROM push_subs ORDER BY endpoint LIMIT ? OFFSET ?').bind(slice.limit, slice.offset).all<{ endpoint: string; cats: string }>();
  return sendPush(env, results.filter(r => (JSON.parse(r.cats) as string[]).some(c => cats.has(c as NewsCategory))).map(r => r.endpoint));
}

export function saveSubscription(db: D1Database, endpoint: string, lang: string, cats: unknown) {
  const list = Array.isArray(cats) ? NEWS_CATS.filter(c => cats.includes(c)) : NEWS_CATS;
  return db.prepare(`INSERT INTO push_subs (endpoint, lang, cats, created_at) VALUES (?, ?, ?, ?)
                     ON CONFLICT (endpoint) DO UPDATE SET lang = excluded.lang, cats = excluded.cats`)
    .bind(endpoint, lang === 'en' || lang === 'ru' ? lang : 'hy', JSON.stringify(list.length ? list : NEWS_CATS), nowIso()).run();
}

/** What a browser shows when it gets a push: the digest, or the story that was just sent. */
export async function latestFor(env: Env, endpoint: string) {
  const db = env.DB;
  const sub = await db.prepare('SELECT lang, cats FROM push_subs WHERE endpoint = ?').bind(endpoint).first<{ lang: 'hy' | 'en' | 'ru'; cats: string }>();
  const lang = sub?.lang || 'hy';
  const cats: string[] = sub ? JSON.parse(sub.cats) : [...NEWS_CATS];
  const last = JSON.parse((await getSetting(db, 'last_push')) || 'null') as
    { kind: 'digest'; key: 'am' | 'pm'; since: string; until: string } | { kind: 'story'; ids: string[] } | null;

  if (last?.kind === 'digest') {
    const items = pickFor(await digestStories(db, last.since, last.until), cats);
    if (items.length) {
      const name = { hy: ['Առավոտյան ամփոփում', 'Երեկոյան ամփոփում'], en: ['Morning digest', 'Evening digest'], ru: ['Утренний дайджест', 'Вечерний дайджест'] }[lang][last.key === 'am' ? 0 : 1];
      const n = items.length;
      const count = lang === 'hy' ? `${n} նյութ` : lang === 'ru' ? `${n} ${n === 1 ? 'новость' : n < 5 ? 'новости' : 'новостей'}` : `${n} ${n === 1 ? 'story' : 'stories'}`;
      const one = new Set(items.map(i => i.category)).size === 1 ? `?cat=${items[0].category}` : '';
      return { title: `${last.key === 'am' ? '🌅' : '🌆'} ${name} · ${count}`, body: items.map(i => i.title[lang] || i.title.en).join(' · '), url: `/${lang}/news${one}`, tag: `digest-${last.until}` };
    }
  }
  const ids = last?.kind === 'story' ? last.ids : [];
  const r = ids.length
    ? await db.prepare(`SELECT id, title_en, title_hy, summary_en, summary_hy, title_ru, summary_ru FROM news WHERE id IN (${ids.map(() => '?').join(',')})
        AND category IN (${cats.map(() => '?').join(',')}) LIMIT 1`).bind(...ids, ...cats).first<Record<string, string>>()
    : null;
  if (!r) return { title: 'The Car Guy', body: { hy: 'Նոր նորություններ կայքում', en: 'New stories on the site', ru: 'Новые материалы на сайте' }[lang], url: `/${lang}/news` };
  return { title: r[`title_${lang}`] || r.title_en, body: r[`summary_${lang}`] || r.summary_en, url: `/${lang}/news/${r.id}`, tag: r.id };
}
