// Admin login: username + password (Cloudflare secrets ADMIN_USERNAME / ADMIN_PASSWORD).
// After login the browser keeps a signed cookie for 7 days.
import type { Env } from './env';

export const SESSION_COOKIE = 'carguy_admin';
export const SESSION_DAYS = 7;
const MAX_FAILS = 10;        // wrong passwords per address…
const FAIL_WINDOW_MIN = 15;  // …within this many minutes

const enc = new TextEncoder();
const b64u = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const loginConfigured = (env: Env) => !!(env.ADMIN_USERNAME && env.ADMIN_PASSWORD);

// The signing key comes from the password, so changing the password signs everyone out.
async function hmac(env: Env, data: string) {
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(`carguy-admin:${env.ADMIN_PASSWORD}`)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

/** Compares two strings without revealing where they differ. */
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}

const isLocal = (req: Request) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(req.url).hostname);
const clientIp = (req: Request) => req.headers.get('cf-connecting-ip') || 'local';

export async function makeSession(env: Env) {
  const exp = Date.now() + SESSION_DAYS * 86400e3;
  return `${exp}.${await hmac(env, `session:${exp}`)}`;
}

export function sessionCookie(req: Request, value: string, maxAge = SESSION_DAYS * 86400) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isLocal(req) ? '' : '; Secure'}`;
}

/** Returns "admin" for a signed-in admin, "local" on this computer, or null. */
export async function adminUser(req: Request, env: Env): Promise<string | null> {
  // On this computer only (next dev, or wrangler dev with ADMIN_LOCAL=1 in .dev.vars)
  if (isLocal(req) && (process.env.NODE_ENV === 'development' || env.ADMIN_LOCAL === '1')) return 'local';
  if (!loginConfigured(env)) return null;
  const raw = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  if (!raw) return null;
  const [exp, sig] = raw.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return null;
  return (await same(sig, await hmac(env, `session:${exp}`))) ? 'admin' : null;
}

/** Checks a login attempt. Returns an error message, or null when the credentials are right. */
export async function checkLogin(req: Request, env: Env, username: string, password: string): Promise<string | null> {
  if (!loginConfigured(env)) return 'Admin login is not set up yet';
  const ip = clientIp(req);
  const since = new Date(Date.now() - FAIL_WINDOW_MIN * 60e3).toISOString();
  const fails = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND at >= ?').bind(ip, since).first<{ n: number }>();
  if ((fails?.n || 0) >= MAX_FAILS) return `Too many attempts. Try again in ${FAIL_WINDOW_MIN} minutes.`;
  const ok = (await same(username, env.ADMIN_USERNAME!)) && (await same(password, env.ADMIN_PASSWORD!));
  if (ok) {
    await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
    return null;
  }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO login_attempts (ip, at) VALUES (?, ?)').bind(ip, new Date().toISOString()),
    env.DB.prepare('DELETE FROM login_attempts WHERE at < ?').bind(new Date(Date.now() - 86400e3).toISOString()),
  ]);
  return 'Wrong username or password';
}
