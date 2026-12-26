'use client';
import Link from 'next/link';
import type { NewsItem } from '@/lib/types';
import type { Locale } from '@/lib/i18n';
import NewsCard from './NewsCard';
import { useInstagram } from './InstagramEmbeds';

type Filter = 'all' | 'drift' | 'rally' | 'f1' | 'wec';

export default function NewsGrid({ items, lang, labels, sampleNote, filter, page }: {
  items: NewsItem[]; lang: Locale; labels: Record<Filter, string>; sampleNote: string; filter: Filter; page: number;
}) {
  useInstagram([filter, page]);
  return (
    <>
      <div className="filters" role="toolbar">
        {(Object.keys(labels) as Filter[]).map(f => (
          <Link key={f} href={f === 'all' ? `/${lang}/news` : `/${lang}/news?cat=${f}`} scroll={false}
            className={`chip${filter === f ? ' on' : ''}`} aria-current={filter === f ? 'page' : undefined}>{labels[f]}</Link>
        ))}
      </div>
      <div className="news-grid">
        {items.some(i => i.sample) && <p className="sample-note">{sampleNote}</p>}
        {items.map(i => <NewsCard key={i.id} item={i} lang={lang} />)}
      </div>
    </>
  );
}
