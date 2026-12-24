import { getEnv, guardAdmin, noStore } from '@/server/next';
import { deleteStory, listNews, saveStory, setStoryStatus } from '@/server/db';
import { cleanStory } from '@/lib/admin-validate';
import { sendStories } from '@/server/telegram';
import { pushStories } from '@/server/push';

export async function GET(req: Request) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  return Response.json({ items: await listNews((await getEnv()).DB, { limit: 100, withHidden: true }) }, { headers: noStore });
}

// { id, status: "published" | "hidden" }  or  { id, delete: true }
export async function POST(req: Request) {
  const denied = await guardAdmin(req, true);
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const { id, status, delete: del } = body;

  // { save: {...story}, notify: true }  — a story written by hand
  if (body.save) {
    try {
      const env = await getEnv();
      const story = cleanStory(body.save);
      const isNew = !story.id;
      if (isNew) {
        const base = story.title.en.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 60).replace(/-$/, '');
        story.id = `${base || 'story'}-${Date.now().toString(36)}`;
      }
      await saveStory(env.DB, story);
      let notified = 0;
      if (isNew && body.notify === true) {
        const [a, b] = await Promise.all([sendStories(env, [story]).catch(() => 0), pushStories(env, [story]).catch(() => 0)]);
        notified = a + b;
        await env.DB.prepare('UPDATE news SET notified = 1 WHERE id = ?').bind(story.id).run();
      }
      return Response.json({ ok: true, id: story.id, notified });
    } catch (err) {
      return Response.json({ error: (err as Error).message }, { status: 400 });
    }
  }

  if (typeof id !== 'string' || !id) return Response.json({ error: 'id is required' }, { status: 400 });
  const db = (await getEnv()).DB;
  if (del === true) await deleteStory(db, id);
  else if (status === 'published' || status === 'hidden') await setStoryStatus(db, id, status);
  else return Response.json({ error: 'Nothing to do' }, { status: 400 });
  return Response.json({ ok: true });
}
