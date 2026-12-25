import Link from 'next/link';
import { getT, type Locale } from '@/lib/i18n';
import ThemeButton from './ThemeButton';
import LangSwitch from './LangSwitch';

type Active = 'home' | 'news' | 'calendar' | 'other';

export default function Header({ lang, active, overHero = false }: { lang: Locale; active: Active; overHero?: boolean }) {
  const t = getT(lang);
  const big = overHero;
  const link = (key: Active, href: string, label: string) =>
    active === key ? null : <Link href={href} className={`nav-${key}`}>{label}</Link>;
  return (
    <header className={`site-header${overHero ? ' over-hero' : ''}`}>
      <Link className="brand" href={`/${lang}`} aria-label="The Car Guy × Dapper Met Tuner">
        <img className="logo-light" src="/logos/carguy-black.png" alt="The Car Guy" height={big ? 64 : 48} />
        <img className="logo-dark" src="/logos/carguy-white.png" alt="The Car Guy" height={big ? 64 : 48} />
        <span className="brand-x">×</span>
        <img className="logo-light dmt" src="/logos/dappermettuner-black.png" alt="Dapper Met Tuner" height={big ? 52 : 40} />
        <img className="logo-dark dmt" src="/logos/dappermettuner-white.png" alt="Dapper Met Tuner" height={big ? 52 : 40} />
      </Link>
      <nav className="site-nav">
        {link('home', `/${lang}`, t('nav.home'))}
        <Link href={`/${lang}/news`} className={active === 'news' ? 'active' : undefined}>{t('nav.news')}</Link>
        <Link href={`/${lang}/calendar`} className={active === 'calendar' ? 'active' : undefined}>{t('nav.calendar')}</Link>
        <Link href={`/${lang}#subscribe`} className="nav-subscribe">{t('nav.subscribe')}</Link>
        <ThemeButton label={t('theme.switch')} />
        <LangSwitch lang={lang} label={t('lang.switch')} />
      </nav>
    </header>
  );
}
