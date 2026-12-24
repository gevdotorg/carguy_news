'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import ThemeButton from '@/components/ThemeButton';
import EventsTab from './EventsTab';
import SourcesTab from './SourcesTab';
import NewsTab from './NewsTab';
import type { Status } from './shared';

export default function Admin() {
  // The open tab lives in the URL (#sources), so a reload keeps it
  const hash = useSyncExternalStore(
    cb => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb); },
    () => location.hash,
    () => '',
  );
  type Tab = 'news' | 'events' | 'sources';
  const tab: Tab = hash === '#sources' ? 'sources' : hash === '#events' ? 'events' : 'news';
  const [status, setStatus] = useState<Status>(null);
  useEffect(() => {
    if (status?.kind !== 'ok') return;
    const id = setTimeout(() => setStatus(null), 3500);
    return () => clearTimeout(id);
  }, [status]);

  const show = (t: Tab) => { setStatus(null); location.replace('#' + t); };

  return (
    <>
      <header className="site-header">
        <Link className="brand" href="/">
          <img className="logo-light" src="/logos/carguy-black.png" alt="The Car Guy" height={40} />
          <img className="logo-dark" src="/logos/carguy-white.png" alt="The Car Guy" height={40} />
        </Link>
        <nav className="site-nav">
          <span className="admin-tag">Admin</span>
          <a href="/hy/calendar" target="_blank" rel="noopener">Calendar ↗</a>
          <ThemeButton label="Dark / light mode" />
        </nav>
      </header>
      <main className="section">
        <div className="wrap admin-wrap">
          <div className="admin-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'news'} className={tab === 'news' ? 'on' : ''} onClick={() => show('news')}>Լուրեր <span>News</span></button>
            <button role="tab" aria-selected={tab === 'events'} className={tab === 'events' ? 'on' : ''} onClick={() => show('events')}>Մրցումներ <span>Armenian events</span></button>
            <button role="tab" aria-selected={tab === 'sources'} className={tab === 'sources' ? 'on' : ''} onClick={() => show('sources')}>Աղբյուրներ <span>News sources</span></button>
          </div>
          <div className={`admin-status ${status?.kind || ''}`} role="status">{status?.msg}</div>
          {tab === 'news' ? <NewsTab setStatus={setStatus} /> : tab === 'events' ? <EventsTab setStatus={setStatus} /> : <SourcesTab setStatus={setStatus} />}
        </div>
      </main>
    </>
  );
}
