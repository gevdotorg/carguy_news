import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getT, isLocale } from '@/lib/i18n';
import { getCalendar } from '@/lib/data';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Calendar from '@/components/Calendar';

// Armenian events come from the database, so this page is built on each visit.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[lang]/calendar'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = getT(lang);
  return { title: t('cal.title'), description: t('cal.lead'), alternates: { canonical: `/${lang}/calendar`, languages: { hy: '/hy/calendar', en: '/en/calendar' } } };
}

export default async function CalendarPage({ params }: PageProps<'/[lang]/calendar'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = getT(lang);
  const { events, updated } = await getCalendar();
  return (
    <div className="page">
      <Header lang={lang} active="calendar" />
      <main className="section cal-page">
        <div className="wrap">
          <h1 className="page-title">{t('cal.title')}</h1>
          <p className="lead">{t('cal.lead')}</p>
          <Calendar events={events} updated={updated} lang={lang} />
        </div>
      </main>
      <Footer lang={lang} />
    </div>
  );
}
