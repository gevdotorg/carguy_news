import { getEnv, guardAdmin, noStore } from '@/server/next';
import { getSetting, listSources, setSetting } from '@/server/db';
import { fillRussian, newsStep, spentThisMonth } from '@/server/pipeline';
import { connectBot } from '@/server/telegram';
import { pushReady } from '@/server/push';
import { loginConfigured } from '@/server/access';

// Overview for the admin page: what is set up, subscribers, recent news checks.
export async function GET(req: Request) {
  const denied = await guardAdmin(req);
  if (denied) return denied;
  const env = await getEnv();
  const db = env.DB;
  const day = new Date().toISOString().slice(0, 10);
  const week = new Date(Date.now() - 7 * 864e5).toISOString();
  const today = new Date(Date.now() - 864e5).toISOString();
  type Subs = { n: number; week: number; hy: number; en: number; ru: number };
  const subsSql = (t: string) => `SELECT COUNT(*) AS n, COALESCE(SUM(created_at >= ?), 0) AS week, COALESCE(SUM(lang = 'hy'), 0) AS hy,
    COALESCE(SUM(lang = 'en'), 0) AS en, COALESCE(SUM(lang = 'ru'), 0) AS ru FROM ${t}`;
  const [runs, tg, push, spent, paused, job, month, stories, sources, failing, lastCheck] = await Promise.all([
    db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT 12').all(),
    db.prepare(subsSql('tg_subs')).bind(week).first<Subs>(),
    db.prepare(subsSql('push_subs')).bind(week).first<Subs>(),
    db.prepare('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM runs WHERE started_at >= ?').bind(day).first<{ c: number }>(),
    getSetting(db, 'paused'),
    db.prepare('SELECT data FROM job WHERE id = 1').first<{ data: string }>(),
    spentThisMonth(db),
    db.prepare(`SELECT COALESCE(SUM(status = 'published'), 0) AS total, COALESCE(SUM(status = 'published' AND created_at >= ?), 0) AS day,
      COALESCE(SUM(status = 'published' AND created_at >= ?), 0) AS week, COALESCE(SUM(status = 'review'), 0) AS review FROM news`)
      .bind(today, week).first<{ total: number; day: number; week: number; review: number }>(),
    listSources(db),
    db.prepare('SELECT id, error FROM source_status WHERE ok = 0').all<{ id: string; error: string }>(),
    db.prepare("SELECT started_at, published FROM runs WHERE trigger NOT IN ('digest', 'translate') ORDER BY id DESC LIMIT 1")
      .first<{ started_at: string; published: number }>(),
  ]);
  const active = sources.filter(s => s.active);
  const failingActive = failing.results.filter(f => active.some(s => s.id === f.id))
    .map(f => ({ name: active.find(s => s.id === f.id)!.name, error: (f.error || '').slice(0, 120) }));
  // Digests at 09:00 and 19:00 Yerevan (UTC+4, no summer time) = 05:00 and 15:00 UTC
  const now = new Date();
  const nextDigest = [5, 15, 29].map(h => Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h)).find(t => t > now.getTime())!;
  return Response.json({
    setup: {
      claude: !!env.ANTHROPIC_API_KEY,
      telegram: !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_WEBHOOK_SECRET),
      push: pushReady(env),
      login: loginConfigured(env),
    },
    model: env.NEWS_MODEL,
    budget: Number(env.NEWS_DAILY_BUDGET_USD || '1'),
    spentToday: spent?.c || 0,
    monthlyBudget: Number(env.NEWS_MONTHLY_BUDGET_USD || '14'),
    spentMonth: month,
    paused: paused === '1',
    subscribers: { telegram: tg?.n || 0, push: push?.n || 0 },
    subs: { telegram: tg, push },
    stories,
    sources: { active: active.length, total: sources.length, failing: failingActive },
    lastCheck,
    // the cron starts a check 3 hours after the last one (it runs every 5 minutes)
    nextCheck: lastCheck ? new Date(Date.parse(lastCheck.started_at) + 3 * 3600e3).toISOString() : null,
    nextDigest: new Date(nextDigest).toISOString(),
    runs: runs.results,
    job: job ? (({ started, step, groups, trigger, batch }) => ({ started, step, steps: groups.length + 1, trigger, waiting: !!batch }))(JSON.parse(job.data)) : null,
  }, { headers: noStore });
}

// { action: "run" | "step" | "pause" | "resume" | "telegram" | "translate" }
export async function POST(req: Request) {
  const denied = await guardAdmin(req, true);
  if (denied) return denied;
  const env = await getEnv();
  const { action } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    // "run" starts a job (or continues the one in progress) and does one step; the page then sends "step" until done
    if (action === 'run' || action === 'step') return Response.json(await newsStep(env, 'admin', action === 'run'));
    if (action === 'pause' || action === 'resume') {
      await setSetting(env.DB, 'paused', action === 'pause' ? '1' : '0');
      return Response.json({ ok: true });
    }
    if (action === 'translate') {
      // Adds Russian to up to 15 stories that lack it; the cost is logged like a news check
      const log: string[] = [];
      const started = new Date().toISOString();
      const cost = await fillRussian(env, log);
      if (log.length) await env.DB.prepare("INSERT INTO runs (started_at, trigger, fetched, candidates, published, cost_usd, log) VALUES (?, 'translate', 0, 0, 0, ?, ?)")
        .bind(started, cost, ['Russian translation of earlier stories (admin)', ...log].join('\n')).run();
      return Response.json({ ok: true, log });
    }
    if (action === 'telegram') return Response.json({ ok: true, bot: await connectBot(env) });
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  }
}
