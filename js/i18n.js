// English / Armenian text. Elements with data-i18n="key" get their text from here.
(function () {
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
    },
  };

  let lang = 'en';
  try { lang = localStorage.getItem('lang') === 'hy' ? 'hy' : 'en'; } catch { /* storage blocked */ }

  function t(key, vars) {
    let s = (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key] || key;
    if (vars) for (const k in vars) s = s.replace(`{${k}}`, vars[k]);
    return s;
  }
  function apply(root = document) {
    document.documentElement.lang = lang === 'hy' ? 'hy' : 'en';
    root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    const btn = document.getElementById('langBtn');
    if (btn) btn.textContent = lang === 'hy' ? 'EN' : 'ՀԱՅ';
  }
  function setLang(l) {
    lang = l;
    try { localStorage.setItem('lang', l); } catch { /* storage blocked */ }
    apply();
    document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: l } }));
  }

  window.i18n = { t, apply, setLang, get lang() { return lang; } };
  document.addEventListener('DOMContentLoaded', () => apply());
})();
