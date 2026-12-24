import { getEnv, guardAdmin, noStore } from '@/server/next';
import { getSetting, setSetting } from '@/server/db';
import { runNews, selfHop } from '@/server/pipeline';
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
  const [runs, tg, push, spent, paused] = await Promise.all([
    db.prepare('SELECT * FROM runs ORDER BY id DESC LIMIT 12').all(),
    db.prepare('SELECT COUNT(*) AS n FROM tg_subs').first<{ n: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM push_subs').first<{ n: number }>(),
    db.prepare('SELECT COALESCE(SUM(cost_usd), 0) AS c FROM runs WHERE started_at >= ?').bind(day).first<{ c: number }>(),
    getSetting(db, 'paused'),
  ]);
  return Response.json({
    setup: {
      claude: !!env.ANTHROPIC_API_KEY,
      telegram: !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_WEBHOOK_SECRET),
      push: pushReady(env),
      login: loginConfigured(env),
    },
    model: env.NEWS_MODEL,
    budget: Number(env.NEWS_DAILY_BUDGET_USD || '1.5'),
    spentToday: spent?.c || 0,
    paused: paused === '1',
    subscribers: { telegram: tg?.n || 0, push: push?.n || 0 },
    runs: runs.results,
  }, { headers: noStore });
}

// { action: "run" | "pause" | "resume" | "telegram" }
export async function POST(req: Request) {
  const denied = await guardAdmin(req, true);
  if (denied) return denied;
  const env = await getEnv();
  const { action } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (action === 'run') return Response.json(await runNews(env, 'admin', process.env.NODE_ENV === 'development' ? undefined : selfHop(env)));
    if (action === 'pause' || action === 'resume') {
      await setSetting(env.DB, 'paused', action === 'pause' ? '1' : '0');
      return Response.json({ ok: true });
    }
    if (action === 'telegram') return Response.json({ ok: true, bot: await connectBot(env) });
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  }
}
