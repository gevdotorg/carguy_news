'use client';
import { useMemo, useState } from 'react';
import { useNow } from '@/lib/use-now';
import type { CalendarEvent, Category, Localized } from '@/lib/types';
import { getT, HY_MONTHS, HY_MONTHS_GEN, RU_MONTHS, RU_MONTHS_SHORT, type Locale } from '@/lib/i18n';

type Filter = 'all' | Category;
const FILTERS: Filter[] = ['all', 'drift', 'rally', 'f1', 'wec', 'armenia'];

// "2027-04-09" is a calendar date: keep it local instead of shifting through UTC
const isDateOnly = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const toDate = (s: string) => (isDateOnly(s) ? new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : new Date(s));
const endOf = (e: CalendarEvent) => { const s = e.end || e.start; const d = toDate(s); if (isDateOnly(s)) d.setHours(23, 59, 59); return d; };
const pad = (n: number) => String(n).padStart(2, '0');

export default function Calendar({ events, updated, lang }: { events: CalendarEvent[]; updated: string | null; lang: Locale }) {
  const t = getT(lang);
  const hy = lang === 'hy';
  const [filter, setFilter] = useState<Filter>('all');
  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming');
  const now = useNow();   // browser only: times use the visitor's time zone

  const ru = lang === 'ru';
  const txt = (v: string | Partial<Localized> | undefined) => (!v ? '' : typeof v === 'string' ? v : (v[lang] || v.en || v.hy) || '');
  const where = (e: CalendarEvent) => {
    const v = txt(e.venue), l = txt(e.location);
    return (v && l.toLowerCase().startsWith(v.toLowerCase()) ? [l] : [v, l]).filter(Boolean).join(' · ');
  };
  // Armenian and Russian names are spelled out: browsers format them inconsistently
  const monthName = (d: Date) => (hy ? HY_MONTHS[d.getMonth()] : ru ? RU_MONTHS[d.getMonth()] : d.toLocaleString('en-GB', { month: 'long' }));
  const monthShort = (d: Date) => (hy ? HY_MONTHS_GEN[d.getMonth()].slice(0, 3) : ru ? RU_MONTHS_SHORT[d.getMonth()] : d.toLocaleString('en-GB', { month: 'short' }));
  const dayMonth = (d: Date) => (hy ? `${d.getDate()} ${HY_MONTHS_GEN[d.getMonth()]}` : ru ? `${d.getDate()} ${RU_MONTHS_SHORT[d.getMonth()]}` : d.toLocaleString('en-GB', { day: 'numeric', month: 'short' }));
  const time = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const weekday = (d: Date) => (hy ? ['Կիր', 'Երկ', 'Երք', 'Չրք', 'Հնգ', 'Ուրբ', 'Շբթ'][d.getDay()] : ru ? ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'][d.getDay()] : d.toLocaleString('en-GB', { weekday: 'short' }));
  const sessionName = (n: string) => hy ? n
    .replace(/^Sprint (Qualifying|Shootout)$/, 'Սպրինտի որակավորում').replace(/^Practice (\d)$/, 'Փորձնական մրցավազք $1')
    .replace(/^Qualifying$/, 'Որակավորում').replace(/^Sprint$/, 'Սպրինտ').replace(/^Race$/, 'Մրցավազք').replace(/^Day (\d)$/, 'Օր $1')
    : ru ? n
    .replace(/^Sprint (Qualifying|Shootout)$/, 'Квалификация спринта').replace(/^Practice (\d)$/, 'Практика $1')
    .replace(/^Qualifying$/, 'Квалификация').replace(/^Sprint$/, 'Спринт').replace(/^Race$/, 'Гонка').replace(/^Day (\d)$/, 'День $1')
    : n;

  const sorted = useMemo(() => [...events].sort((a, b) => +toDate(a.start) - +toDate(b.start)), [events]);

  function addToCalendar(e: CalendarEvent) {
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const esc = (s: string) => s.replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//thecarguy//race-calendar//EN', 'CALSCALE:GREGORIAN'];
    const vevent = (uid: string, title: string, start: string, end?: string) => {
      lines.push('BEGIN:VEVENT', `UID:${uid}@thecarguy`, `DTSTAMP:${stamp(new Date())}`);
      if (isDateOnly(start)) {
        const x = toDate(end || start); x.setDate(x.getDate() + 1);
        lines.push(`DTSTART;VALUE=DATE:${start.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}`);
      } else lines.push(`DTSTART:${stamp(new Date(start))}`, `DTEND:${stamp(new Date(end || start))}`);
      lines.push(`SUMMARY:${esc(title)}`, `LOCATION:${esc(where(e))}`, 'END:VEVENT');
    };
    if (e.sessions?.length) e.sessions.forEach((s, i) => vevent(`${e.id}-${i}`, `${txt(e.name)} — ${s.name}`, s.start, s.end));
    else vevent(e.id, txt(e.name), e.start, e.end);
    lines.push('END:VCALENDAR');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' })), download: `${e.id}.ics` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const controls = (
    <div className="cal-controls">
      <div className="filters" role="toolbar">
        {FILTERS.map(f => (
          <button key={f} className={`chip${filter === f ? ' on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? t('filter.all') : t('cat.' + f)}
          </button>
        ))}
      </div>
      <div className="seg">
        <button className={when === 'upcoming' ? 'on' : ''} onClick={() => setWhen('upcoming')}>{t('cal.upcoming')}</button>
        <button className={when === 'past' ? 'on' : ''} onClick={() => setWhen('past')}>{t('cal.past')}</button>
      </div>
    </div>
  );

  if (!now) return <>{controls}<div className="cal-list" aria-busy="true" /></>;

  const inFilter = (e: CalendarEvent) => filter === 'all' || e.category === filter;
  const list = sorted.filter(inFilter).filter(e => (when === 'upcoming' ? endOf(e) >= now : endOf(e) < now));
  if (when === 'past') list.reverse();

  const next = sorted.find(e => inFilter(e) && !e.cancelled && endOf(e) >= now);
  let nextStart: Date | null = null;
  if (next) {
    const s = next.sessions?.length ? (next.sessions.find(x => new Date(x.end || x.start) >= now) || next.sessions[0]) : null;
    nextStart = s ? new Date(s.start) : toDate(next.start);
  }
  const countdown = (d: Date) => {
    const ms = +d - +now;
    if (ms <= 0) return t('cal.live');
    const days = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5);
    return hy ? `${days} օր ${h} ժամ` : ru ? `${days} д ${h} ч` : `${days}d ${h}h`;
  };

  const groups: { key: string; date: Date; items: CalendarEvent[] }[] = [];
  for (const e of list) {
    const d = toDate(e.start), key = `${d.getFullYear()}-${d.getMonth()}`;
    if (groups.at(-1)?.key !== key) groups.push({ key, date: d, items: [] });
    groups.at(-1)!.items.push(e);
  }

  const dateBlock = (e: CalendarEvent) => {
    const s = toDate(e.start), en = toDate(e.end || e.start);
    const same = s.toDateString() === en.toDateString(), sameMonth = s.getMonth() === en.getMonth();
    return (
      <div className="cal-date">
        <b>{same ? s.getDate() : `${s.getDate()}–${en.getDate()}`}</b>
        <span>{same || sameMonth ? monthShort(s) : `${monthShort(s)}–${monthShort(en)}`}</span>
      </div>
    );
  };

  return (
    <>
      {next && nextStart && when === 'upcoming' && (
        <div className={`next-up cat-bg-${next.category}`}>
          <div>
            <div className="eyebrow">{t('cal.next')}</div>
            <h2>{txt(next.name)}</h2>
            <div className="next-where">{where(next)}</div>
          </div>
          <div className="next-count"><b>{countdown(nextStart)}</b><span>{dayMonth(nextStart)}</span></div>
        </div>
      )}
      {controls}
      <div className="cal-list">
        {groups.length === 0 && <p className="sample-note">{t(filter === 'armenia' ? 'cal.emptyArmenia' : 'cal.empty')}</p>}
        {groups.map(g => (
          <section key={g.key}>
            <h2 className="cal-month">{monthName(g.date)} <span>{g.date.getFullYear()}</span></h2>
            {g.items.map(e => {
              const live = toDate(e.start) <= now && endOf(e) >= now;
              return (
                <article key={e.id} className={`cal-event${e.cancelled ? ' is-cancelled' : ''}`}>
                  {dateBlock(e)}
                  <div className="cal-info">
                    <div className="card-meta">
                      <span className={`chip-sm cat-${e.category}`}>{t('cat.' + e.category)}</span>
                      <span className="cal-series">{txt(e.series)}{e.region ? ` · ${t('region.' + e.region)}` : ''}</span>
                      {(e.leagues || []).map(l => <span key={l} className="chip-sm sample">{l}</span>)}
                      {live && <span className="chip-sm live">{t('cal.live')}</span>}
                      {e.cancelled && <span className="chip-sm sample">{t('cal.cancelled')}</span>}
                    </div>
                    <h3>{txt(e.name)}</h3>
                    <div className="cal-where">{where(e)}</div>
                    {e.note && <div className="cal-note">{txt(e.note)}</div>}
                    {e.link && <a className="cal-link" href={e.link} target="_blank" rel="noopener">{t('cal.details')} →</a>}
                    {!!e.sessions?.length && (
                      <details className="cal-sessions">
                        <summary>{t('cal.sessions')} ({e.sessions.length})</summary>
                        <ul>
                          {e.sessions.map((s, i) => {
                            const d = new Date(s.start);
                            return (
                              <li key={i} className={s.cancelled ? 'cancelled' : undefined}>
                                <span>{sessionName(s.name)}</span>
                                <time dateTime={s.start}>{weekday(d)} {dayMonth(d)} · {time(d)}</time>
                              </li>
                            );
                          })}
                        </ul>
                      </details>
                    )}
                  </div>
                  <button className="btn ghost cal-add" onClick={() => addToCalendar(e)}>＋ <span>{t('cal.add')}</span></button>
                </article>
              );
            })}
          </section>
        ))}
      </div>
      <p className="cal-foot">{t('cal.sources')} {updated && `${t('cal.updated')} ${dayMonth(new Date(updated))}.`}</p>
    </>
  );
}
