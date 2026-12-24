import Link from 'next/link';
import type { NewsItem } from '@/lib/types';
import { formatNewsDate, getT, type Locale } from '@/lib/i18n';
import { InstagramPost } from './InstagramEmbeds';

export function NewsMedia({ item, lang, title }: { item: NewsItem; lang: Locale; title: string }) {
  const t = getT(lang);
  const m = item.media || { type: 'artwork' as const };
  if (m.type === 'youtube' && m.id) {
    return (
      <div className="card-media video">
        <iframe loading="lazy" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(m.id)}`} title={title}
          allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen />
      </div>
    );
  }
  if (m.type === 'instagram' && m.url) return <div className="card-media"><InstagramPost url={m.url} /></div>;
  return <div className={`card-media cat-art art-${item.category}`}><span>{t('cat.' + item.category)}</span></div>;
}

export function Badges({ item, lang }: { item: NewsItem; lang: Locale }) {
  const t = getT(lang);
  return (
    <>
      <span className={`chip-sm cat-${item.category}`}>{t('cat.' + item.category)}</span>
      {item.insider && <span className="chip-sm insider">{t('badge.insider')}</span>}
      {item.sample && <span className="chip-sm sample">{t('badge.sample')}</span>}
    </>
  );
}

export default function NewsCard({ item, lang }: { item: NewsItem; lang: Locale }) {
  const t = getT(lang);
  const title = item.title[lang] || item.title.en;
  const href = `/${lang}/news/${item.id}`;
  return (
    <article className="news-card">
      <NewsMedia item={item} lang={lang} title={title} />
      <div className="card-body">
        <div className="card-meta"><Badges item={item} lang={lang} /><time dateTime={item.date}>{formatNewsDate(item.date, lang)}</time></div>
        <h3><Link href={href} className="card-link">{title}</Link></h3>
        <p>{item.summary[lang] || item.summary.en}</p>
        {item.source?.url && (
          <a className="source" href={item.source.url} target="_blank" rel="noopener">{t('card.source', { s: item.source.name })} ↗</a>
        )}
      </div>
    </article>
  );
}
