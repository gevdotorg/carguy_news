import { getEnv, guardAdmin, noStore } from '@/server/next';
import { countNews, decideReview, deleteStory, listNews, reviewQueue, saveStory, setStoryStatus } from '@/server/db';

const PER_PAGE = 20;
import { cleanStory } from '@/lib/admin-validate';
import { notifyStory } from '@/server/pipeline';
import { translateToRussian } from '@/server/summarize';
import { resolveShareLink } from '@/server/links';

export async function GET(req: Request) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const db = (await getEnv()).DB;
  // ?page=2 — 20 stories a page, newest first
  const page = Math.max(1, Math.floor(Number(new URL(req.url).searchParams.get('page'))) || 1);
  const [items, total, review] = await Promise.all([
    listNews(db, { limit: PER_PAGE, offset: (page - 1) * PER_PAGE, withHidden: true }),
    countNews(db, { withHidden: true }),
    reviewQueue(db),
  ]);
  return Response.json({ items, total, page, pages: Math.max(1, Math.ceil(total / PER_PAGE)), review }, { headers: noStore });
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
      const raw = body.save as Record<string, unknown>;
      if (typeof raw.mediaLink === 'string') raw.mediaLink = await resolveShareLink(raw.mediaLink.trim());
      const story = cleanStory(raw);
      const isNew = !story.id;
      if (isNew) {
        const base = story.title.en.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 60).replace(/-$/, '');
        story.id = `${base || 'story'}-${Date.now().toString(36)}`;
      }
      // Russian left empty: Claude translates it (a fraction of a cent). If that fails, the
      // story is saved anyway, readers see English, and the next news check adds the Russian.
      let translated = false;
      if (!story.title.ru && env.ANTHROPIC_API_KEY) {
        try {
          const { stories } = await translateToRussian(env, [story]);
          if (stories[0]) { story.title.ru = stories[0].title_ru.trim(); story.summary.ru = stories[0].summary_ru.trim(); translated = true; }
        } catch { /* filled in later by the news job */ }
      }
      await saveStory(env.DB, story);
      let notified = 0;
      if (isNew && body.notify === true) {
        notified = await notifyStory(env, story.id);
        await env.DB.prepare('UPDATE news SET notified = 1 WHERE id = ?').bind(story.id).run();
      }
      return Response.json({ ok: true, id: story.id, notified, translated });
    } catch (err) {
      return Response.json({ error: (err as Error).message }, { status: 400 });
    }
  }

  if (typeof id !== 'string' || !id) return Response.json({ error: 'id is required' }, { status: 400 });

  // { id, review: "publish" | "publish-notify" | "reject" }  — decision on a possible duplicate (temporary)
  if (body.review) {
    const env = await getEnv();
    const decision = body.review === 'reject' ? 'rejected' : 'published';
    if (!(await decideReview(env.DB, id, decision))) return Response.json({ error: 'This story is not waiting for review' }, { status: 404 });
    let notified = 0;
    if (body.review === 'publish-notify') {
      notified = await notifyStory(env, id);
      await env.DB.prepare('UPDATE news SET notified = 1 WHERE id = ?').bind(id).run();
    }
    return Response.json({ ok: true, notified });
  }
  const db = (await getEnv()).DB;
  if (del === true) await deleteStory(db, id);
  else if (status === 'published' || status === 'hidden') await setStoryStatus(db, id, status);
  else return Response.json({ error: 'Nothing to do' }, { status: 400 });
  return Response.json({ ok: true });
}
