// Helpers for Next.js pages and API routes: access to Cloudflare bindings and the admin check.
import 'server-only';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { adminUser } from './access';
import type { Env } from './env';

export async function getEnv() {
  return (await getCloudflareContext({ async: true })).env as Env;
}

/** For admin API routes: returns an error response unless the request comes from a signed-in admin. */
export async function guardAdmin(req: Request, write = false): Promise<Response | null> {
  const env = await getEnv();
  if (!(await adminUser(req, env))) return Response.json({ error: 'Please sign in to the admin page first' }, { status: 401 });
  if (write) {
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin) return Response.json({ error: 'Forbidden' }, { status: 403 });
  }
  return null;
}

export const noStore = { 'Cache-Control': 'no-store' };
