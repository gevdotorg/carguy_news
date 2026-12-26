import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { alternates, getT, isLocale } from '@/lib/i18n';
import { getNews } from '@/lib/data';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Viewer from '@/components/viewer/Viewer';
import PageEffects from '@/components/PageEffects';
import Subscribe from '@/components/Subscribe';
import InstagramLoader, { InstagramPost } from '@/components/InstagramEmbeds';
import NewsCard from '@/components/NewsCard';

export async function generateMetadata({ params }: PageProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return { alternates: alternates(lang) };
}

// News comes from the database, so this page is built on each visit.
export const dynamic = 'force-dynamic';

const POSTS = [
  { handle: 'thecarguyarm', url: 'https://www.instagram.com/p/DejqUs1IxXH/' },
  { handle: 'dappermettuner_team', url: 'https://www.instagram.com/p/DXeJIcajCsD/' },
];

export default async function Home({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getT(lang);
  const news = await getNews(3);
  const latest = news.slice(0, 3);

  return (
    <div className="home">
      <Header lang={lang} active="home" overHero />

      <section className="hero" id="hero">
        <Viewer loadingText={t('loading')} />
        {/* CC BY 4.0 requires this credit: small and faint, just under the car */}
        <div className="model-credit">
            {t('credit.model')}{' '}
            <a href="https://sketchfab.com/3d-models/free-lancia-delta-hf-integrale-evo-2-85614131e0dc4613a948472aaa935fc7" target="_blank" rel="noopener">“FREE Lancia Delta HF Integrale evo 2”</a>
            {' — '}<a href="https://sketchfab.com/begemot.988888" target="_blank" rel="noopener">TARANTULA</a>,{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>
        </div>
        <div className="hero-fade" />
        <div className="hero-intro" id="heroIntro">
          <div className="eyebrow">{t('hero.eyebrow')}</div>
          <h1>{t('hero.title')}</h1>
          <p>{t('hero.sub')}</p>
          <div className="hero-ctas">
            <a className="btn primary" href="#subscribe">{t('hero.cta')}</a>
            <Link className="btn ghost" href={`/${lang}/news`}>{t('hero.cta2')}</Link>
          </div>
        </div>
        <a className="scroll-cue" href="#subscribe" aria-label="Scroll down"><span /></a>
      </section>

      <section className="section subscribe reveal" id="subscribe">
        <div className="wrap">
          <h2>{t('sub.title')}</h2>
          <p className="lead">{t('sub.text')}</p>
          <Subscribe
            cats={(['drift', 'rally', 'f1'] as const).map(key => ({ key, name: t('cat.' + key), desc: t(`cat.${key}.desc`) }))}
            lang={lang}
            labels={{
              telegram: t('btn.telegram'), push: t('btn.push'), tgSoon: t('tg.soon'), pushSoon: t('push.soon'),
              pushOn: t('push.on'), pushOff: t('push.off'), pushOffDone: t('push.offDone'), pushDenied: t('push.denied'),
              pushUnsupported: t('push.unsupported'), pushIos: t('push.ios'), pushError: t('push.error'),
            }}
          />
        </div>
      </section>

      <section className="section insta reveal">
        <div className="wrap">
          <h2>{t('insta.title')}</h2>
          <div className="insta-grid">
            {POSTS.map(p => (
              <div className="insta-item" key={p.handle}>
                <a className="insta-handle" href={`https://www.instagram.com/${p.handle}/`} target="_blank" rel="noopener">@{p.handle}</a>
                <InstagramPost url={p.url} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section latest reveal">
        <div className="wrap">
          <div className="section-head">
            <h2>{t('latest.title')}</h2>
            <Link className="more" href={`/${lang}/news`}>{t('latest.all')}</Link>
          </div>
          <div className="news-grid">
            {news.some(n => n.sample) && <p className="sample-note">{t('news.sample')}</p>}
            {latest.map(n => <NewsCard key={n.id} item={n} lang={lang} />)}
          </div>
        </div>
      </section>

      <Footer lang={lang} />
      <PageEffects />
      <InstagramLoader />
    </div>
  );
}
