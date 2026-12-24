import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getT, isLocale } from '@/lib/i18n';
import { getNews } from '@/lib/data';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import NewsGrid from '@/components/NewsGrid';

// News comes from the database, so this page is built on each visit.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[lang]/news'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return { title: getT(lang)('news.title'), alternates: { canonical: `/${lang}/news`, languages: { hy: '/hy/news', en: '/en/news' } } };
}

export default async function NewsPage({ params, searchParams }: PageProps<'/[lang]/news'>) {
  const { lang } = await params;
  const cat = (await searchParams).cat;
  if (!isLocale(lang)) notFound();
  const t = getT(lang);
  const items = await getNews();
  return (
    <div className="page">
      <Header lang={lang} active="news" />
      <main className="section">
        <div className="wrap">
          <h1 className="page-title">{t('news.title')}</h1>
          <NewsGrid
            items={items}
            initial={typeof cat === 'string' ? cat : undefined}
            lang={lang}
            sampleNote={t('news.sample')}
            labels={{ all: t('filter.all'), drift: t('cat.drift'), rally: t('cat.rally'), f1: t('cat.f1'), wec: t('cat.wec') }}
          />
        </div>
      </main>
      <Footer lang={lang} />
    </div>
  );
}
