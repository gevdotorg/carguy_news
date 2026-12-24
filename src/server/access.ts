// Admin login: Cloudflare Access puts a signed token on every request it lets through.
// We check that token here too, so the admin API is safe even if the Access rule is changed by mistake.
import type { Env } from './env';

type Jwk = JsonWebKey & { kid: string };
let certs: { at: number; keys: Jwk[] } | null = null;

const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(fromB64u(s)));

async function keys(team: string, refresh = false) {
  if (!certs || refresh || Date.now() - certs.at > 3600e3) {
    const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
    certs = { at: Date.now(), keys: ((await res.json()) as { keys: Jwk[] }).keys };
  }
  return certs.keys;
}

export const accessConfigured = (env: Env) => !!(env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD);

/** Returns the signed-in admin's email, "local" when running on this computer, or null. */
export async function adminUser(req: Request, env: Env): Promise<string | null> {
  // On this computer only (next dev, or wrangler dev with ADMIN_LOCAL=1 in .dev.vars)
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(req.url).hostname);
  if (local && (process.env.NODE_ENV === 'development' || env.ADMIN_LOCAL === '1')) return 'local';
  if (!accessConfigured(env)) return null;
  const token = req.headers.get('cf-access-jwt-assertion');
  if (!token) return null;
  try {
    const [h, p, s] = token.split('.');
    const header = json(h), payload = json(p);
    const now = Date.now() / 1000;
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (header.alg !== 'RS256' || payload.iss !== `https://${env.ACCESS_TEAM_DOMAIN}` || !aud.includes(env.ACCESS_AUD) || payload.exp < now) return null;
    let jwk = (await keys(env.ACCESS_TEAM_DOMAIN)).find(k => k.kid === header.kid);
    if (!jwk) jwk = (await keys(env.ACCESS_TEAM_DOMAIN, true)).find(k => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64u(s), new TextEncoder().encode(`${h}.${p}`));
    return ok ? payload.email || 'admin' : null;
  } catch {
    return null;
  }
}
