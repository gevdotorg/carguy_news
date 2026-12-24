import { getEnv, noStore } from '@/server/next';
import { latestFor, saveSubscription, validEndpoint } from '@/server/push';

// GET: the public key browsers need to subscribe
export async function GET() {
  const env = await getEnv();
  return Response.json({ key: env.VAPID_PRIVATE_KEY ? env.VAPID_PUBLIC_KEY : '' }, { headers: noStore });
}

// POST { action: "subscribe", endpoint, lang, cats } | { action: "unsubscribe", endpoint } | { action: "latest", endpoint }
export async function POST(req: Request) {
  const env = await getEnv();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const { action, endpoint } = body as { action?: string; endpoint?: unknown };
  if (!validEndpoint(endpoint)) return Response.json({ error: 'Invalid subscription' }, { status: 400 });
  if (action === 'subscribe') {
    await saveSubscription(env.DB, endpoint, String(body.lang || 'hy'), body.cats);
    return Response.json({ ok: true });
  }
  if (action === 'unsubscribe') {
    await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run();
    return Response.json({ ok: true });
  }
  if (action === 'latest') return Response.json(await latestFor(env, endpoint), { headers: noStore });
  return Response.json({ error: 'Unknown action' }, { status: 400 });
}
