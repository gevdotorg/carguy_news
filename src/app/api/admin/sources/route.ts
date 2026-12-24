import { getEnv, guardAdmin, noStore } from '@/server/next';
import { listSources, replaceSources, sourceStatus } from '@/server/db';
import { cleanSource } from '@/lib/admin-validate';

export async function GET(req: Request) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const db = (await getEnv()).DB;
  const [sources, status] = await Promise.all([listSources(db), sourceStatus(db)]);
  return Response.json({ sources, status }, { headers: noStore });
}

export async function PUT(req: Request) {
  const denied = await guardAdmin(req, true);
  if (denied) return denied;
  try {
    const data = (await req.json()) as Record<string, unknown> | null;
    if (!Array.isArray(data?.sources)) throw new Error('sources must be a list');
    const sources = (data!.sources as unknown[]).map(cleanSource);
    await replaceSources((await getEnv()).DB, sources);
    return Response.json({ ok: true, count: sources.length });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
