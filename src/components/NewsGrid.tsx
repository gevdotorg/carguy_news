'use client';
import { useState } from 'react';
import type { NewsItem } from '@/lib/types';
import type { Locale } from '@/lib/i18n';
import NewsCard from './NewsCard';
import { useInstagram } from './InstagramEmbeds';

type Filter = 'all' | 'drift' | 'rally' | 'f1' | 'wec';

const FILTERS: Filter[] = ['all', 'drift', 'rally', 'f1', 'wec'];

export default function NewsGrid({ items, lang, labels, sampleNote, initial }: {
  items: NewsItem[]; lang: Locale; labels: Record<Filter, string>; sampleNote: string; initial?: string;
}) {
  // ?cat=drift (from the digest's "All drifting news" link) opens the page on that category
  const [filter, setFilter] = useState<Filter>(FILTERS.includes(initial as Filter) ? (initial as Filter) : 'all');
  const list = items.filter(i => filter === 'all' || i.category === filter);
  useInstagram([filter]);
  return (
    <>
      <div className="filters" role="toolbar">
        {(Object.keys(labels) as Filter[]).map(f => (
          <button key={f} className={`chip${filter === f ? ' on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>{labels[f]}</button>
        ))}
      </div>
      <div className="news-grid">
        {items.some(i => i.sample) && <p className="sample-note">{sampleNote}</p>}
        {list.map(i => <NewsCard key={i.id} item={i} lang={lang} />)}
      </div>
    </>
  );
}
