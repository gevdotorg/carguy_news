import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { getT, isLocale, LOCALES } from '@/lib/i18n';
import { SITE_URL } from '@/lib/config';
import { THEME_SCRIPT } from '@/lib/theme';
import '@/styles/base.css';
import '@/styles/site.css';

export function generateStaticParams() {
  return LOCALES.map(lang => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = getT(lang);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t('meta.title'), template: `%s — The Car Guy` },
    description: t('meta.description'),
    openGraph: { siteName: 'The Car Guy', locale: { hy: 'hy_AM', en: 'en_US', ru: 'ru_RU' }[lang], type: 'website' },
  };
}

export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#eceef1' }, { media: '(prefers-color-scheme: dark)', color: '#0c0d0f' }],
};

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
