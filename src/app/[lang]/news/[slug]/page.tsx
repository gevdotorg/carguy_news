import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import Link from 'next/link';
import type { Metadata } from 'next';
import { formatNewsDate, getT, isLocale, LOCALES, type Locale } from '@/lib/i18n';
import { getNews, getNewsItem } from '@/lib/data';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import NewsCard, { Badges, NewsMedia } from '@/components/NewsCard';
import InstagramLoader from '@/components/InstagramEmbeds';

export function generateStaticParams() {
  return LOCALES.flatMap(lang => getNews().map(n => ({ lang, slug: n.id })));
}

// Title, summary and link preview for Google, Telegram, Instagram and other apps
export async function generateMetadata({ params }: PageProps<'/[lang]/news/[slug]'>): Promise<Metadata> {
  const { lang, slug } = await params;
  const item = getNewsItem(slug);
  if (!item || !isLocale(lang)) return {};
  const title = item.title[lang] || item.title.en;
  const description = item.summary[lang] || item.summary.en;
  return {
    title,
    description,
    alternates: { canonical: `/${lang}/news/${slug}`, languages: { hy: `/hy/news/${slug}`, en: `/en/news/${slug}` } },
    openGraph: { type: 'article', title, description, publishedTime: item.date, url: `/${lang}/news/${slug}` },
    twitter: { card: 'summary', title, description },
    robots: item.sample ? { index: false } : undefined,
  };
}

// Header and footer are shared by every story; only the story itself depends on the URL,
// so it streams inside <Suspense> (stories added after the build still open quickly).
export default async function Article({ params }: PageProps<'/[lang]/news/[slug]'>) {
  const lang = await rootLang();
  if (!lang || !isLocale(lang)) notFound();
  return (
    <div className="page">
      <Header lang={lang} active="news" />
      <main className="section article">
        <Suspense fallback={<div className="wrap article-wrap"><div className="article-skeleton" aria-busy="true" /></div>}>
          <Story params={params} lang={lang} />
        </Suspense>
      </main>
      <Footer lang={lang} />
      <InstagramLoader />
    </div>
  );
}

async function Story({ params, lang }: { params: PageProps<'/[lang]/news/[slug]'>['params']; lang: Locale }) {
  const { slug } = await params;
  const item = getNewsItem(slug);
  if (!item) notFound();
  const t = getT(lang);
  const title = item.title[lang] || item.title.en;
  const related = getNews().filter(n => n.id !== item.id && n.category === item.category).slice(0, 3);

  return (
    <>
      <div className="wrap article-wrap">
        <Link className="more" href={`/${lang}/news`}>{t('article.back')}</Link>
        <div className="card-meta article-meta"><Badges item={item} lang={lang} /><time dateTime={item.date}>{formatNewsDate(item.date, lang)}</time></div>
        <h1 className="article-title">{title}</h1>
        <NewsMedia item={item} lang={lang} title={title} />
        <p className="article-summary">{item.summary[lang] || item.summary.en}</p>
        {item.source?.url && (
          <div className="article-source">
            <p>{t('article.summaryNote')}</p>
            <a className="btn primary" href={item.source.url} target="_blank" rel="noopener">{t('card.source', { s: item.source.name })} ↗</a>
          </div>
        )}
        {item.sample && <p className="sample-note">{t('news.sample')}</p>}
      </div>
      {related.length > 0 && (
        <div className="wrap">
          <h2 className="related-title">{t('article.related')}</h2>
          <div className="news-grid">{related.map(n => <NewsCard key={n.id} item={n} lang={lang} />)}</div>
        </div>
      )}
    </>
  );
}
