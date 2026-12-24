import { getEnv, noStore } from '@/server/next';
import { adminUser, checkLogin, makeSession, sessionCookie } from '@/server/access';

// GET: am I signed in?
export async function GET(req: Request) {
  const user = await adminUser(req, await getEnv());
  return Response.json({ user }, { status: user ? 200 : 401, headers: noStore });
}

// POST { username, password }
export async function POST(req: Request) {
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) return Response.json({ error: 'Forbidden' }, { status: 403 });
  const env = await getEnv();
  const { username, password } = (await req.json().catch(() => ({}))) as { username?: unknown; password?: unknown };
  if (typeof username !== 'string' || typeof password !== 'string' || username.length > 200 || password.length > 200) {
    return Response.json({ error: 'Enter username and password' }, { status: 400 });
  }
  const error = await checkLogin(req, env, username, password);
  if (error) return Response.json({ error }, { status: 401 });
  return Response.json({ ok: true }, { headers: { ...noStore, 'Set-Cookie': sessionCookie(req, await makeSession(env)) } });
}
