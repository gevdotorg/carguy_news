import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';
import { LOCALES } from '@/lib/i18n';
import { getNews } from '@/lib/data';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const news = await getNews(500);
  const pages = ['', '/news', '/calendar', '/privacy'];
  const alt = (p: string) => ({ languages: Object.fromEntries(LOCALES.map(l => [l, `${SITE_URL}/${l}${p}`])) });
  return [
    ...LOCALES.flatMap(l => pages.map(p => ({ url: `${SITE_URL}/${l}${p}`, alternates: alt(p) }))),
    ...news.filter(n => !n.sample).flatMap(n =>
      LOCALES.map(l => ({ url: `${SITE_URL}/${l}/news/${n.id}`, lastModified: n.date, alternates: alt(`/news/${n.id}`) }))),
  ];
}
