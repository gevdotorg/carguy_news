import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { alternates, isLocale, type Locale } from '@/lib/i18n';
import Header from '@/components/Header';
import Footer from '@/components/Footer';

const TEXT: Record<Locale, { title: string; updated: string; sections: [string, string[]][] }> = {
  en: {
    title: 'Privacy',
    updated: 'Last updated: 26 December 2026',
    sections: [
      ['In short', [
        'This site has no user accounts, no ads and no tracking or analytics cookies. We keep only what is needed to send you the news you asked for.',
        'We count visits anonymously with Cloudflare Web Analytics, which uses no cookies and does not follow you across sites. We see only totals, such as how many people opened a page and from which country.',
      ]],
      ['Telegram', [
        'If you subscribe through our Telegram bot, we store your Telegram chat ID, the topics you chose and your language. We use them only to send you new stories.',
        'Send /stop to the bot (or block it) and we delete this information.',
      ]],
      ['Browser notifications', [
        'If you turn on notifications, your browser gives us a technical address for its push service (from Google, Mozilla, Apple or Microsoft) and we store it with your language. It does not contain your name or email.',
        'Turn notifications off on the home page, or block them in your browser, and we delete it.',
      ]],
      ['Settings stored in your browser', [
        'We remember your dark or light mode choice in your browser (local storage) and your language in a cookie named "lang". Neither is sent to anyone else.',
      ]],
      ['Content from other services', [
        'Some pages show Instagram posts and YouTube videos using their official embeds. When these load, Instagram (Meta) or YouTube (Google) may receive your IP address and set their own cookies, under their own privacy policies. YouTube videos use the privacy-enhanced "youtube-nocookie.com" address.',
        'Our news stories are short summaries written with the help of AI (Claude by Anthropic) from public news feeds, with a link to the original source.',
      ]],
      ['Hosting', [
        'The site runs on Cloudflare, which processes technical data such as IP addresses to deliver and protect the site.',
      ]],
      ['Contact', [
        'Questions about your data: write to us on Instagram, @thecarguyarm.',
      ]],
    ],
  },
  hy: {
    title: 'Գաղտնիություն',
    updated: 'Վերջին թարմացում՝ 2026 թ. դեկտեմբերի 26',
    sections: [
      ['Կարճ', [
        'Այս կայքում չկան օգտատիրոջ հաշիվներ, գովազդ կամ հետևող ու վերլուծական cookie-ներ։ Մենք պահում ենք միայն այն, ինչ անհրաժեշտ է ձեր ընտրած նորություններն ուղարկելու համար։',
        'Այցելությունները հաշվում ենք անանուն՝ Cloudflare Web Analytics-ով, որը cookie-ներ չի օգտագործում և ձեզ այլ կայքերում չի հետևում։ Մենք տեսնում ենք միայն ընդհանուր թվեր, օրինակ՝ քանի մարդ է բացել էջը և որ երկրից։',
      ]],
      ['Telegram', [
        'Եթե բաժանորդագրվում եք մեր Telegram բոտի միջոցով, մենք պահում ենք ձեր Telegram չատի ID-ն, ընտրած թեմաները և լեզուն։ Դրանք օգտագործում ենք միայն նոր նյութեր ուղարկելու համար։',
        'Ուղարկեք /stop բոտին (կամ արգելափակեք այն), և մենք կջնջենք այս տվյալները։',
      ]],
      ['Բրաուզերի ծանուցումներ', [
        'Եթե միացնում եք ծանուցումները, ձեր բրաուզերը մեզ տալիս է իր push ծառայության տեխնիկական հասցեն (Google, Mozilla, Apple կամ Microsoft), և մենք այն պահում ենք ձեր լեզվի հետ։ Այն չի պարունակում ձեր անունը կամ էլ. փոստը։',
        'Անջատեք ծանուցումները գլխավոր էջում կամ արգելափակեք դրանք բրաուզերում, և մենք այն կջնջենք։',
      ]],
      ['Բրաուզերում պահվող կարգավորումներ', [
        'Մուգ կամ բաց ռեժիմի ընտրությունը պահվում է ձեր բրաուզերում (local storage), իսկ լեզուն՝ «lang» անունով cookie-ում։ Դրանք ոչ մեկին չեն ուղարկվում։',
      ]],
      ['Այլ ծառայությունների բովանդակություն', [
        'Որոշ էջերում Instagram-ի գրառումներ և YouTube-ի տեսանյութեր են ցուցադրվում դրանց պաշտոնական ներդրման միջոցով։ Բեռնվելիս Instagram-ը (Meta) կամ YouTube-ը (Google) կարող են ստանալ ձեր IP հասցեն և տեղադրել իրենց cookie-ները՝ իրենց գաղտնիության քաղաքականության համաձայն։ YouTube-ի տեսանյութերն օգտագործում են գաղտնիությունը պահպանող «youtube-nocookie.com» հասցեն։',
        'Մեր նյութերը հանրային լրահոսերից AI-ի (Anthropic-ի Claude) օգնությամբ գրված կարճ ամփոփումներ են՝ սկզբնաղբյուրի հղումով։',
      ]],
      ['Հոսթինգ', [
        'Կայքն աշխատում է Cloudflare-ում, որը կայքը մատուցելու և պաշտպանելու համար մշակում է տեխնիկական տվյալներ, օրինակ՝ IP հասցեներ։',
      ]],
      ['Կապ', [
        'Ձեր տվյալների վերաբերյալ հարցերով գրեք մեզ Instagram-ում՝ @thecarguyarm։',
      ]],
    ],
  },
  ru: {
    title: 'Конфиденциальность',
    updated: 'Последнее обновление: 26 декабря 2026',
    sections: [
      ['Коротко', [
        'На сайте нет аккаунтов, рекламы, отслеживающих и аналитических cookie. Мы храним только то, что нужно, чтобы присылать вам выбранные новости.',
        'Мы анонимно считаем посещения с помощью Cloudflare Web Analytics: он не использует cookie и не следит за вами на других сайтах. Мы видим только общие цифры — например, сколько человек открыли страницу и из какой страны.',
      ]],
      ['Telegram', [
        'Если вы подписываетесь через нашего Telegram-бота, мы храним ID вашего чата, выбранные темы и язык. Они используются только для отправки новых материалов.',
        'Отправьте боту /stop (или заблокируйте его) — и мы удалим эти данные.',
      ]],
      ['Уведомления в браузере', [
        'Если вы включаете уведомления, браузер передаёт нам технический адрес своего push-сервиса (Google, Mozilla, Apple или Microsoft), и мы храним его вместе с вашим языком. В нём нет вашего имени или e-mail.',
        'Отключите уведомления на главной странице или заблокируйте их в браузере — и мы его удалим.',
      ]],
      ['Настройки в вашем браузере', [
        'Выбор тёмной или светлой темы хранится в вашем браузере (local storage), а язык — в cookie с именем «lang». Они никому не передаются.',
      ]],
      ['Контент других сервисов', [
        'На некоторых страницах публикации Instagram и видео YouTube показаны через их официальные встраивания. При загрузке Instagram (Meta) или YouTube (Google) могут получить ваш IP-адрес и установить свои cookie по своим правилам конфиденциальности. Видео YouTube используют адрес «youtube-nocookie.com» с усиленной конфиденциальностью.',
        'Наши материалы — короткие пересказы, написанные с помощью ИИ (Claude от Anthropic) по открытым новостным лентам, со ссылкой на первоисточник.',
      ]],
      ['Хостинг', [
        'Сайт работает на Cloudflare, который обрабатывает технические данные, например IP-адреса, чтобы доставлять и защищать сайт.',
      ]],
      ['Контакты', [
        'Вопросы о ваших данных: пишите нам в Instagram, @thecarguyarm.',
      ]],
    ],
  },
};

export async function generateMetadata({ params }: PageProps<'/[lang]/privacy'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return { title: TEXT[lang].title, alternates: alternates(lang, '/privacy') };
}

export default async function Privacy({ params }: PageProps<'/[lang]/privacy'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = TEXT[lang];
  return (
    <div className="page">
      <Header lang={lang} active="other" />
      <main className="section">
        <div className="wrap article-wrap privacy">
          <h1 className="page-title">{t.title}</h1>
          <p className="sample-note">{t.updated}</p>
          {t.sections.map(([h, ps]) => (
            <section key={h}>
              <h2>{h}</h2>
              {ps.map(p => <p key={p}>{p}</p>)}
            </section>
          ))}
        </div>
      </main>
      <Footer lang={lang} />
    </div>
  );
}
