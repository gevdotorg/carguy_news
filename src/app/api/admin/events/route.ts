import { getEnv, guardAdmin, noStore } from '@/server/next';
import { listEvents, replaceEvents } from '@/server/db';
import { cleanEvent } from '@/lib/admin-validate';

export async function GET(req: Request) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  return Response.json({ events: await listEvents((await getEnv()).DB) }, { headers: noStore });
}

export async function PUT(req: Request) {
  const denied = await guardAdmin(req, true);
  if (denied) return denied;
  try {
    const data = (await req.json()) as Record<string, unknown> | null;
    if (!Array.isArray(data?.events)) throw new Error('events must be a list');
    const events = (data!.events as unknown[]).map(cleanEvent).sort((a: { start: string }, b: { start: string }) => a.start.localeCompare(b.start));
    await replaceEvents((await getEnv()).DB, events);
    return Response.json({ ok: true, count: events.length });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
