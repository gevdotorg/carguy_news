import { connection } from 'next/server';
import { canWrite, readJson, sameOrigin, writeJson } from '@/lib/admin-store';
import { cleanSource } from '@/lib/admin-validate';

const FILE = 'news-sources.json';

export async function GET() {
  await connection();
  return Response.json(await readJson(FILE, { sources: [] }), { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(req: Request) {
  if (!canWrite()) return Response.json({ error: 'Saving is not available here yet' }, { status: 403 });
  if (!sameOrigin(req)) return Response.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const data = await req.json();
    if (!Array.isArray(data?.sources)) throw new Error('sources must be a list');
    const sources = data.sources.map(cleanSource);
    await writeJson(FILE, { updated: new Date().toISOString(), sources });
    return Response.json({ ok: true, count: sources.length });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
