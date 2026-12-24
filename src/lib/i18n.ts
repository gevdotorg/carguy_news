// English / Armenian text. Used by server and client components alike.
export const LOCALES = ['hy', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export const isLocale = (v: string): v is Locale => (LOCALES as readonly string[]).includes(v);

const STRINGS = {
  en: {
      'nav.news': 'News',
      'nav.home': 'Home',
      'nav.subscribe': 'Subscribe',
      'loading': 'Loading…',
      'hero.eyebrow': 'Drifting · Rally · Formula 1',
      'hero.title': 'The motorsport news you actually follow',
      'hero.sub': 'Drifting, rally and Formula 1 news every day in Armenian and English, plus insider stories from the drift paddock. Get only the categories you choose, on Telegram or in your browser.',
      'hero.cta': 'Subscribe for free',
      'hero.cta2': 'Read the news',
      'sub.title': 'Get only the news you care about',
      'sub.text': "Pick a category and we'll notify you the moment something happens — on Telegram or right in your browser.",
      'cat.drift': 'Drifting',
      'cat.rally': 'Rally',
      'cat.f1': 'Formula 1',
      'cat.drift.desc': 'Events, builds and insider news from the paddock',
      'cat.rally.desc': 'WRC stages, results and team news',
      'cat.f1.desc': 'Race weekends, transfers and tech',
      'btn.telegram': 'Subscribe on Telegram',
      'btn.push': 'Get browser notifications',
      'tg.soon': 'The Telegram bot goes live together with the site.',
      'push.soon': 'Browser notifications switch on when the site goes live.',
      'insta.title': 'From our Instagram',
      'latest.title': 'Latest news',
      'latest.all': 'All news →',
      'news.title': 'News',
      'news.sample': 'Sample stories — real news will appear here automatically.',
      'filter.all': 'All',
      'nav.calendar': 'Calendar',
      'cat.wec': 'WEC',
      'cat.armenia': 'Armenia',
      'cal.title': 'Race calendar',
      'cal.lead': 'Every round of the season in one place: drifting, rally, Formula 1 and WEC. Times are shown in your local time zone.',
      'cal.upcoming': 'Upcoming',
      'cal.past': 'Past',
      'cal.next': 'Next up',
      'cal.live': 'Live now',
      'cal.cancelled': 'Cancelled',
      'cal.sessions': 'Session times',
      'cal.add': 'Add to calendar',
      'cal.details': 'Details',
      'cal.empty': 'No events here yet.',
      'cal.emptyArmenia': 'Armenian events will appear here soon.',
      'cal.sources': 'Dates from official series schedules and OpenF1. Always check the organiser before travelling.',
      'cal.updated': 'Updated',
      'region.USA': 'USA',
      'region.Europe': 'Europe',
      'region.Russia': 'Russia',
      'badge.insider': 'Insider',
      'badge.sample': 'Sample',
      'card.source': 'Read the full story at {s}',
      'credit.model': '3D model:',
    'article.back': '← All news',
    'article.related': 'More news',
    'article.summaryNote': 'This is our short summary. The full story, photos and details are at the source.',
    'meta.title': 'The Car Guy — Drifting, Rally & F1 News',
    'meta.description': 'Drifting, rally and Formula 1 news in Armenian and English, by thecarguyarm and dappermettuner_team.',
    'lang.switch': 'Switch language',
    'theme.switch': 'Dark / light mode',
    'notfound.title': 'Page not found',
    'notfound.back': 'Back to home',
  },
  hy: {
      'nav.news': 'Նորություններ',
      'nav.home': 'Գլխավոր',
      'nav.subscribe': 'Բաժանորդագրվել',
      'loading': 'Բեռնվում է…',
      'hero.eyebrow': 'Դրիֆթ · Ռալի · Ֆորմուլա 1',
      'hero.title': 'Մոտոսպորտի նորությունները, որոնց իսկապես հետևում եք',
      'hero.sub': 'Դրիֆթի, ռալիի և Ֆորմուլա 1-ի նորություններ ամեն օր՝ հայերեն և անգլերեն, ինչպես նաև ներքին պատմություններ դրիֆթի աշխարհից։ Ստացեք միայն ձեր ընտրած կատեգորիաները՝ Telegram-ով կամ բրաուզերում։',
      'hero.cta': 'Բաժանորդագրվել անվճար',
      'hero.cta2': 'Կարդալ նորությունները',
      'sub.title': 'Ստացեք միայն ձեզ հետաքրքրող նորությունները',
      'sub.text': 'Ընտրեք կատեգորիան, և մենք անմիջապես կտեղեկացնենք ձեզ՝ Telegram-ով կամ հենց բրաուզերում։',
      'cat.drift': 'Դրիֆթ',
      'cat.rally': 'Ռալի',
      'cat.f1': 'Ֆորմուլա 1',
      'cat.drift.desc': 'Մրցումներ, մեքենաների պատրաստում և ներքին նորություններ',
      'cat.rally.desc': 'WRC-ի փուլեր, արդյունքներ և թիմերի նորություններ',
      'cat.f1.desc': 'Մրցարշավներ, տրանսֆերներ և տեխնիկա',
      'btn.telegram': 'Բաժանորդագրվել Telegram-ով',
      'btn.push': 'Ստանալ բրաուզերի ծանուցումներ',
      'tg.soon': 'Telegram բոտը կգործարկվի կայքի հետ միասին։',
      'push.soon': 'Բրաուզերի ծանուցումները կգործեն կայքի գործարկումից հետո։',
      'insta.title': 'Մեր Instagram-ից',
      'latest.title': 'Վերջին նորությունները',
      'latest.all': 'Բոլոր նորությունները →',
      'news.title': 'Նորություններ',
      'news.sample': 'Օրինակային նյութեր․ իրական նորություններն այստեղ կհայտնվեն ավտոմատ կերպով։',
      'filter.all': 'Բոլորը',
      'nav.calendar': 'Օրացույց',
      'cat.wec': 'WEC',
      'cat.armenia': 'Հայաստան',
      'cal.title': 'Մրցումների օրացույց',
      'cal.lead': 'Սեզոնի բոլոր փուլերը մեկ տեղում՝ դրիֆթ, ռալի, Ֆորմուլա 1 և WEC։ Ժամերը ցույց են տրված ձեր տեղական ժամով։',
      'cal.upcoming': 'Առաջիկա',
      'cal.past': 'Անցած',
      'cal.next': 'Հաջորդը',
      'cal.live': 'Ուղիղ եթեր',
      'cal.cancelled': 'Չեղարկված',
      'cal.sessions': 'Փուլերի ժամերը',
      'cal.add': 'Ավելացնել օրացույցում',
      'cal.details': 'Մանրամասներ',
      'cal.empty': 'Այստեղ դեռ մրցումներ չկան։',
      'cal.emptyArmenia': 'Հայաստանի մրցումները շուտով կհայտնվեն այստեղ։',
      'cal.sources': 'Ամսաթվերը՝ սերիաների պաշտոնական ժամանակացույցերից և OpenF1-ից։ Ճամփորդելուց առաջ ստուգեք կազմակերպչի մոտ։',
      'cal.updated': 'Թարմացվել է',
      'region.USA': 'ԱՄՆ',
      'region.Europe': 'Եվրոպա',
      'region.Russia': 'Ռուսաստան',
      'badge.insider': 'Ինսայդ',
      'badge.sample': 'Օրինակ',
      'card.source': 'Ամբողջական նյութը՝ {s}',
      'credit.model': '3D մոդել՝',
    'article.back': '← Բոլոր նորությունները',
    'article.related': 'Այլ նորություններ',
    'article.summaryNote': 'Սա մեր համառոտ ամփոփումն է։ Ամբողջական նյութը, լուսանկարները և մանրամասները՝ աղբյուրում։',
    'meta.title': 'The Car Guy — Դրիֆթ, ռալի և Ֆորմուլա 1',
    'meta.description': 'Դրիֆթի, ռալիի և Ֆորմուլա 1-ի նորություններ հայերեն և անգլերեն՝ thecarguyarm-ից և dappermettuner_team-ից։',
    'lang.switch': 'Փոխել լեզուն',
    'theme.switch': 'Մուգ / բաց ռեժիմ',
    'notfound.title': 'Էջը չի գտնվել',
    'notfound.back': 'Վերադառնալ գլխավոր էջ',
  },
} as const;

export type MessageKey = keyof (typeof STRINGS)['en'];

export function getT(lang: Locale) {
  return (key: string, vars?: Record<string, string>) => {
    const table = STRINGS[lang] as Record<string, string>;
    let s = table[key] ?? (STRINGS.en as Record<string, string>)[key] ?? key;
    if (vars) for (const k in vars) s = s.replace(`{${k}}`, vars[k]);
    return s;
  };
}
export type T = ReturnType<typeof getT>;

// Armenian month names (browsers often lack hy formatting)
export const HY_MONTHS = ['հունվար', 'փետրվար', 'մարտ', 'ապրիլ', 'մայիս', 'հունիս', 'հուլիս', 'օգոստոս', 'սեպտեմբեր', 'հոկտեմբեր', 'նոյեմբեր', 'դեկտեմբեր'];
export const HY_MONTHS_GEN = HY_MONTHS.map(m => m + 'ի');
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "24 December" / "24 դեկտեմբերի" — uses UTC so server and browser agree. */
export function formatNewsDate(iso: string, lang: Locale) {
  const d = new Date(iso);
  return lang === 'hy' ? `${d.getUTCDate()} ${HY_MONTHS_GEN[d.getUTCMonth()]}` : `${d.getUTCDate()} ${EN_MONTHS[d.getUTCMonth()]}`;
}
