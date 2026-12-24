import { getEnv } from '@/server/next';
import { handleUpdate } from '@/server/telegram';

// Telegram sends every message to the bot here. The secret header proves it really is Telegram.
export async function POST(req: Request) {
  const env = await getEnv();
  const secret = req.headers.get('x-telegram-bot-api-secret-token');
  if (!env.TELEGRAM_WEBHOOK_SECRET || secret !== env.TELEGRAM_WEBHOOK_SECRET) return new Response('Forbidden', { status: 403 });
  try {
    await handleUpdate(env, (await req.json()) as Parameters<typeof handleUpdate>[1]);
  } catch (err) {
    console.error('telegram update failed', err);
  }
  return new Response('ok'); // always 200, or Telegram keeps resending
}
