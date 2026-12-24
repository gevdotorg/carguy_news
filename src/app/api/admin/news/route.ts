import { getEnv, guardAdmin, noStore } from '@/server/next';
import { deleteStory, listNews, setStoryStatus } from '@/server/db';

export async function GET(req: Request) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  return Response.json({ items: await listNews((await getEnv()).DB, { limit: 100, withHidden: true }) }, { headers: noStore });
}

// { id, status: "published" | "hidden" }  or  { id, delete: true }
export async function POST(req: Request) {
  const denied = await guardAdmin(req, true);
  if (denied) return denied;
  const { id, status, delete: del } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof id !== 'string' || !id) return Response.json({ error: 'id is required' }, { status: 400 });
  const db = (await getEnv()).DB;
  if (del === true) await deleteStory(db, id);
  else if (status === 'published' || status === 'hidden') await setStoryStatus(db, id, status);
  else return Response.json({ error: 'Nothing to do' }, { status: 400 });
  return Response.json({ ok: true });
}
