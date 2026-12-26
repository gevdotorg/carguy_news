import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { alternates, getT, isLocale } from '@/lib/i18n';
import { getNewsPage } from '@/lib/data';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import NewsGrid from '@/components/NewsGrid';
import Pagination from '@/components/Pagination';

const CATS = ['drift', 'rally', 'f1', 'wec'] as const;

// News comes from the database, so this page is built on each visit.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[lang]/news'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  return { title: getT(lang)('news.title'), alternates: alternates(lang, '/news') };
}

export default async function NewsPage({ params, searchParams }: PageProps<'/[lang]/news'>) {
  const { lang } = await params;
  const sp = await searchParams;
  if (!isLocale(lang)) notFound();
  const t = getT(lang);
  // ?cat=drift (from the digest's "All drifting news" link) and ?page=2
  const cat = CATS.find(c => c === sp.cat);
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const { items, pages } = await getNewsPage(page, cat);
  if (page > pages) notFound();
  const href = (n: number) => {
    const q = new URLSearchParams({ ...(cat ? { cat } : {}), ...(n > 1 ? { page: String(n) } : {}) }).toString();
    return `/${lang}/news${q ? `?${q}` : ''}`;
  };
  return (
    <div className="page">
      <Header lang={lang} active="news" />
      <main className="section">
        <div className="wrap">
          <h1 className="page-title">{t('news.title')}</h1>
          <NewsGrid
            items={items}
            filter={cat ?? 'all'}
            page={page}
            lang={lang}
            sampleNote={t('news.sample')}
            labels={{ all: t('filter.all'), drift: t('cat.drift'), rally: t('cat.rally'), f1: t('cat.f1'), wec: t('cat.wec') }}
          />
          <Pagination page={page} pages={pages} href={href} labels={{ prev: t('pager.prev'), next: t('pager.next') }} />
        </div>
      </main>
      <Footer lang={lang} />
    </div>
  );
}
