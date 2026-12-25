import { getEnv, guardAdmin, noStore } from '@/server/next';
import { getSetting, setSetting } from '@/server/db';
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
  const [runs, tg, push, spent, paused, job, month] = await Promise.all([
    db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT 12').all(),
    db.prepare('SELECT COUNT(*) AS n FROM tg_subs').first<{ n: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM push_subs').first<{ n: number }>(),
    db.prepare('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM runs WHERE started_at >= ?').bind(day).first<{ c: number }>(),
    getSetting(db, 'paused'),
    db.prepare('SELECT data FROM job WHERE id = 1').first<{ data: string }>(),
    spentThisMonth(db),
  ]);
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
