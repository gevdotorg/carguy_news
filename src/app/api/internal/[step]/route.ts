// Steps of the news job, called by the job itself (never by visitors): see src/server/pipeline.ts.
import { getEnv } from '@/server/next';
import { collect, notifySlice } from '@/server/pipeline';
import type { Source } from '@/lib/admin-validate';

export async function POST(req: Request, { params }: RouteContext<'/api/internal/[step]'>) {
  const env = await getEnv();
  if (!env.INTERNAL_SECRET || req.headers.get('x-internal-key') !== env.INTERNAL_SECRET) return new Response('Forbidden', { status: 403 });
  const { step } = await params;
  const body = (await req.json()) as Record<string, unknown>;
  if (step === 'collect') return Response.json(await collect(env, body.sources as Source[], String(body.started)));
  if (step === 'notify') {
    const sent = await notifySlice(env, body.ids as string[], body.kind === 'push' ? 'push' : 'telegram', Number(body.offset) || 0, Number(body.limit) || 35);
    return Response.json({ sent });
  }
  return new Response('Not found', { status: 404 });
}
