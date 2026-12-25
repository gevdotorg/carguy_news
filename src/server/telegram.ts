// Telegram bot: subscriptions by category (buttons in the chat) and new-story messages.
import { NEWS_CATS, type NewsCategory, type NewsItem } from '../lib/types';
import { nowIso, siteUrl, type Env } from './env';

type Lang = 'hy' | 'en' | 'ru';
const LANGS: Lang[] = ['hy', 'en', 'ru'];
const LANG_BUTTON: Record<Lang, string> = { hy: '🇦🇲 Հայերեն', en: '🇬🇧 English', ru: '🇷🇺 Русский' };
type Sub = { chat_id: number; lang: Lang; cats: NewsCategory[] };

const T = {
  hy: {
    cat: { drift: 'Դրիֆթ', rally: 'Ռալի', f1: 'Ֆորմուլա 1', wec: 'WEC' } as Record<NewsCategory, string>,
    hello: 'Բարև։ Ես The Car Guy-ի նորությունների բոտն եմ։\nԸնտրեք, թե որ թեմաներով ուղարկեմ նորությունները ✅',
    menu: 'Ձեր թեմաները ✅ (սեղմեք՝ միացնելու կամ անջատելու համար)',
    none: 'Թեմա ընտրված չէ, նորություններ չեմ ուղարկի։',
    stopped: 'Բաժանորդագրությունը դադարեցված է։ Վերսկսելու համար՝ /start',
    stop: 'Դադարեցնել',
    more: 'Կարդալ ավելին',
    breaking: '⚡ Շտապ լուր',
    digest: { am: '🌅 Առավոտյան ամփոփում', pm: '🌆 Երեկոյան ամփոփում' },
    all: { drift: 'Բոլոր դրիֆթի լուրերը', rally: 'Բոլոր ռալիի լուրերը', f1: 'Ֆորմուլա 1-ի բոլոր լուրերը', wec: 'WEC-ի բոլոր լուրերը' } as Record<NewsCategory, string>,
    help: 'Հրամաններ՝\n/start — թեմաների ընտրություն\n/stop — դադարեցնել',
  },
  en: {
    cat: { drift: 'Drifting', rally: 'Rally', f1: 'Formula 1', wec: 'WEC' } as Record<NewsCategory, string>,
    hello: "Hi! I'm The Car Guy news bot.\nPick the topics you want news about ✅",
    menu: 'Your topics ✅ (tap to switch on or off)',
    none: "No topics selected, so I won't send news.",
    stopped: 'You are unsubscribed. To start again: /start',
    stop: 'Stop',
    more: 'Read more',
    breaking: '⚡ Breaking',
    digest: { am: '🌅 Morning digest', pm: '🌆 Evening digest' },
    all: { drift: 'All drifting news', rally: 'All rally news', f1: 'All Formula 1 news', wec: 'All WEC news' } as Record<NewsCategory, string>,
    help: 'Commands:\n/start — choose topics\n/stop — unsubscribe',
  },
  ru: {
    cat: { drift: 'Дрифт', rally: 'Ралли', f1: 'Формула 1', wec: 'WEC' } as Record<NewsCategory, string>,
    hello: 'Привет! Я бот новостей The Car Guy.\nВыберите темы, по которым присылать новости ✅',
    menu: 'Ваши темы ✅ (нажмите, чтобы включить или выключить)',
    none: 'Темы не выбраны, поэтому новости присылать не буду.',
    stopped: 'Подписка отключена. Чтобы начать снова: /start',
    stop: 'Отписаться',
    more: 'Читать дальше',
    breaking: '⚡ Срочно',
    digest: { am: '🌅 Утренний дайджест', pm: '🌆 Вечерний дайджест' },
    all: { drift: 'Все новости дрифта', rally: 'Все новости ралли', f1: 'Все новости Формулы 1', wec: 'Все новости WEC' } as Record<NewsCategory, string>,
    help: 'Команды:\n/start — выбрать темы\n/stop — отписаться',
  },
};

export async function tg(env: Env, method: string, body: unknown) {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: unknown; error_code?: number };
  return { status: res.status, ...data };
}

async function getSub(db: D1Database, chatId: number): Promise<Sub | null> {
  const r = await db.prepare('SELECT * FROM tg_subs WHERE chat_id = ?').bind(chatId).first<{ chat_id: number; lang: Lang; cats: string }>();
  return r ? { ...r, cats: JSON.parse(r.cats) } : null;
}
const saveSub = (db: D1Database, s: Sub) =>
  db.prepare(`INSERT INTO tg_subs (chat_id, lang, cats, created_at) VALUES (?, ?, ?, ?)
              ON CONFLICT (chat_id) DO UPDATE SET lang = excluded.lang, cats = excluded.cats`)
    .bind(s.chat_id, s.lang, JSON.stringify(s.cats), nowIso()).run();

const keyboard = (s: Sub) => {
  const t = T[s.lang];
  const btn = (c: NewsCategory) => ({ text: `${s.cats.includes(c) ? '✅' : '▫️'} ${t.cat[c]}`, callback_data: `t:${c}` });
  return {
    inline_keyboard: [
      [btn('drift'), btn('rally')],
      [btn('f1'), btn('wec')],
      LANGS.filter(l => l !== s.lang).map(l => ({ text: LANG_BUTTON[l], callback_data: `lang:${l}` })),
      [{ text: t.stop, callback_data: 'stop' }],
    ],
  };
};
const menuText = (s: Sub) => (s.cats.length ? T[s.lang].menu : `${T[s.lang].menu}\n\n${T[s.lang].none}`);

type Update = {
  message?: { chat: { id: number; type: string }; text?: string; from?: { language_code?: string } };
  callback_query?: { id: string; data?: string; message?: { chat: { id: number }; message_id: number } };
};

/** Handles one message or button press sent to the bot. */
export async function handleUpdate(env: Env, u: Update) {
  const db = env.DB;
  if (u.message?.text) {
    const chatId = u.message.chat.id;
    const [cmd, payload = ''] = u.message.text.trim().split(/\s+/, 2);
    if (cmd.startsWith('/start')) {
      // Deep link from the site: t.me/<bot>?start=drift-hy  (category or "all", then language)
      const [cat, l] = payload.toLowerCase().split('-');
      const old = await getSub(db, chatId);
      const code = u.message.from?.language_code;
      const lang: Lang = (LANGS as string[]).includes(l) ? (l as Lang) : old?.lang || (code === 'hy' || code === 'ru' ? code : code ? 'en' : 'hy');
      const cats = new Set(old?.cats || []);
      if (cat === 'all') NEWS_CATS.forEach(c => cats.add(c));
      else if ((NEWS_CATS as string[]).includes(cat)) cats.add(cat as NewsCategory);
      const sub: Sub = { chat_id: chatId, lang, cats: NEWS_CATS.filter(c => cats.has(c)) };
      await saveSub(db, sub);
      await tg(env, 'sendMessage', { chat_id: chatId, text: `${T[lang].hello}\n\n${menuText(sub)}`, reply_markup: keyboard(sub) });
    } else if (cmd.startsWith('/stop')) {
      const old = await getSub(db, chatId);
      await db.prepare('DELETE FROM tg_subs WHERE chat_id = ?').bind(chatId).run();
      await tg(env, 'sendMessage', { chat_id: chatId, text: T[old?.lang || 'hy'].stopped });
    } else {
      const old = await getSub(db, chatId);
      await tg(env, 'sendMessage', { chat_id: chatId, text: T[old?.lang || 'hy'].help });
    }
    return;
  }

  const q = u.callback_query;
  if (q?.message && q.data) {
    const chatId = q.message.chat.id;
    const sub = (await getSub(db, chatId)) || { chat_id: chatId, lang: 'hy' as Lang, cats: [] };
    if (q.data === 'stop') {
      await db.prepare('DELETE FROM tg_subs WHERE chat_id = ?').bind(chatId).run();
      await tg(env, 'answerCallbackQuery', { callback_query_id: q.id });
      await tg(env, 'editMessageText', { chat_id: chatId, message_id: q.message.message_id, text: T[sub.lang].stopped });
      return;
    }
    if (q.data.startsWith('lang:') && (LANGS as string[]).includes(q.data.slice(5))) sub.lang = q.data.slice(5) as Lang;
    else if (q.data === 'lang') sub.lang = LANGS[(LANGS.indexOf(sub.lang) + 1) % LANGS.length]; // buttons in older messages
    if (q.data.startsWith('t:')) {
      const c = q.data.slice(2) as NewsCategory;
      if (NEWS_CATS.includes(c)) sub.cats = sub.cats.includes(c) ? sub.cats.filter(x => x !== c) : NEWS_CATS.filter(x => x === c || sub.cats.includes(x));
    }
    await saveSub(db, sub);
    await tg(env, 'answerCallbackQuery', { callback_query_id: q.id });
    await tg(env, 'editMessageText', { chat_id: chatId, message_id: q.message.message_id, text: menuText(sub), reply_markup: keyboard(sub) });
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Sends new stories to everyone subscribed to their category. Returns how many messages went out. */
export async function sendStories(env: Env, stories: NewsItem[], slice = { offset: 0, limit: 1e6 }, breaking = false) {
  if (!env.TELEGRAM_BOT_TOKEN || !stories.length) return 0;
  const { results } = await env.DB.prepare('SELECT * FROM tg_subs ORDER BY chat_id LIMIT ? OFFSET ?').bind(slice.limit, slice.offset).all<{ chat_id: number; lang: Lang; cats: string }>();
  let sent = 0;
  for (const r of results) {
    const cats: string[] = JSON.parse(r.cats);
    const lang = r.lang;
    for (const s of stories.filter(x => cats.includes(x.category))) {
      const url = `${siteUrl(env)}/${lang}/news/${s.id}`;
      const text = `${breaking ? `${T[lang].breaking}\n\n` : ''}<b>${esc(s.title[lang] || s.title.en)}</b>\n\n${esc(s.summary[lang] || s.summary.en)}\n\n<a href="${url}">${T[lang].more} →</a>`;
      const res = await tg(env, 'sendMessage', { chat_id: r.chat_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } });
      if (res.ok) sent++;
      else if (res.error_code === 403 || res.error_code === 400) {
        // The person blocked the bot or deleted the chat
        await env.DB.prepare('DELETE FROM tg_subs WHERE chat_id = ?').bind(r.chat_id).run();
        break;
      }
      await new Promise(ok => setTimeout(ok, 40)); // stay well under Telegram's limit
    }
  }
  return sent;
}

const firstSentence = (t: string) => { const m = t.match(/^.{20,170}?[.!?։](\s|$)/u); return m ? m[0].trim() : t.length > 170 ? `${t.slice(0, 167).trimEnd()}…` : t; };

/** Sends the digest: each subscriber gets one message with the top stories in their categories. */
export async function sendDigest(env: Env, stories: NewsItem[], key: 'am' | 'pm', slice: { offset: number; limit: number }) {
  const { results } = await env.DB.prepare('SELECT * FROM tg_subs ORDER BY chat_id LIMIT ? OFFSET ?').bind(slice.limit, slice.offset).all<{ chat_id: number; lang: Lang; cats: string }>();
  let sent = 0;
  for (const r of results) {
    const cats: string[] = JSON.parse(r.cats);
    const top = stories.filter(s => cats.includes(s.category)).slice(0, 3);
    if (!top.length) continue;
    const lang = r.lang, t = T[lang], site = siteUrl(env);
    const items = top.map((s, i) => `${i + 1}. <b><a href="${site}/${lang}/news/${s.id}">${esc(s.title[lang] || s.title.en)}</a></b>\n${esc(firstSentence(s.summary[lang] || s.summary.en))}`);
    const links = [...new Set(top.map(s => s.category as NewsCategory))].map(c => `📰 <a href="${site}/${lang}/news?cat=${c}">${t.all[c]} →</a>`);
    const text = `<b>${t.digest[key]}</b>\n\n${items.join('\n\n')}\n\n${links.join('\n')}`;
    const res = await tg(env, 'sendMessage', { chat_id: r.chat_id, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } });
    if (res.ok) sent++;
    else if (res.error_code === 403 || res.error_code === 400) await env.DB.prepare('DELETE FROM tg_subs WHERE chat_id = ?').bind(r.chat_id).run();
    await new Promise(ok => setTimeout(ok, 40));
  }
  return sent;
}

/** Points the bot at this site (run from the admin page). */
export async function connectBot(env: Env) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) throw new Error('TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET are not set');
  const hook = await tg(env, 'setWebhook', {
    url: `${siteUrl(env)}/api/telegram`,
    secret_token: env.TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: true,
  });
  if (!hook.ok) throw new Error(hook.description || 'setWebhook failed');
  await tg(env, 'setMyCommands', { commands: [{ command: 'start', description: 'Թեմաներ / Topics' }, { command: 'stop', description: 'Դադարեցնել / Unsubscribe' }] });
  await tg(env, 'setMyCommands', { language_code: 'ru', commands: [{ command: 'start', description: 'Темы' }, { command: 'stop', description: 'Отписаться' }] });
  const me = await tg(env, 'getMe', {});
  return (me.result as { username?: string })?.username || '';
}
