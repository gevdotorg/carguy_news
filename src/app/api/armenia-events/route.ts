import { connection } from 'next/server';
import { canWrite, readJson, sameOrigin, writeJson } from '@/lib/admin-store';
import { cleanEvent } from '@/lib/admin-validate';

const FILE = 'calendar-armenia.json';

export async function GET() {
  await connection(); // always read fresh, never prerender
  return Response.json(await readJson(FILE, { events: [] }), { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(req: Request) {
  if (!canWrite()) return Response.json({ error: 'Saving is not available here yet' }, { status: 403 });
  if (!sameOrigin(req)) return Response.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const data = await req.json();
    if (!Array.isArray(data?.events)) throw new Error('events must be a list');
    const events = data.events.map(cleanEvent).sort((a: { start: string }, b: { start: string }) => a.start.localeCompare(b.start));
    await writeJson(FILE, { updated: new Date().toISOString(), events });
    return Response.json({ ok: true, count: events.length });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
