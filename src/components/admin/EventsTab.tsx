'use client';
import { useEffect, useRef, useState } from 'react';
import { api, fmtDate, type Status } from './shared';
import { useNow } from '@/lib/use-now';
import DeleteButton from './DeleteButton';

type Ev = { id: string; category?: string; series: string; name: { hy: string; en: string; ru?: string }; venue: string; location: string; start: string; end: string; link?: string; note?: string };
const EMPTY = { id: '', category: 'armenia', series: 'Drift', name_hy: '', name_en: '', name_ru: '', venue: '', location: '', start: '', end: '', link: '', note: '' };
const TYPES = ['Drift', 'Rally', 'Circuit racing', 'Hill climb', 'Drag racing', 'Karting', 'Car meet / show', 'Other'];
const CATS: [string, string][] = [['armenia', 'Հայաստան · Armenia'], ['drift', 'Դրիֆթ · Drifting (international)'], ['rally', 'Ռալի · Rally (international)'], ['f1', 'Ֆորմուլա 1 · F1'], ['wec', 'WEC']];
const catLabel = (c?: string) => (CATS.find(x => x[0] === (c || 'armenia')) || CATS[0])[1];
const API = '/api/admin/events';

export default function EventsTab({ setStatus }: { setStatus: (s: Status) => void }) {
  const [events, setEvents] = useState<Ev[]>([]);
  const [form, setForm] = useState(EMPTY);
  const formRef = useRef<HTMLFormElement>(null);
  const now = useNow();
  const today = now ? now.toISOString().slice(0, 10) : ''; // used to dim past events

  const load = () => api<{ events: Ev[] }>(API).then(d => setEvents(d.events || []));
  useEffect(() => { load().catch(() => setStatus({ msg: 'Չհաջողվեց միանալ սերվերին — Could not reach the server.', kind: 'err' })); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(next: Ev[], okMsg: string) {
    try { await api(API, { method: 'PUT', body: JSON.stringify({ events: next }) }); await load(); setStatus({ msg: okMsg, kind: 'ok' }); return true; }
    catch (err) { setStatus({ msg: (err as Error).message, kind: 'err' }); return false; }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const item: Ev = {
      id: form.id || `${form.category === 'armenia' ? 'am' : 'ev'}-${Date.now().toString(36)}`, category: form.category, series: form.series.trim(),
      name: { hy: form.name_hy.trim(), en: form.name_en.trim(), ...(form.name_ru.trim() ? { ru: form.name_ru.trim() } : {}) }, venue: form.venue.trim(), location: form.location.trim(),
      start: form.start, end: form.end || form.start, link: form.link.trim(), note: form.note.trim(),
    };
    if (!item.name.hy && !item.name.en) return setStatus({ msg: 'Լրացրեք անվանումը (Name is required)', kind: 'err' });
    if (item.end < item.start) return setStatus({ msg: 'Ավարտը չի կարող լինել սկզբից առաջ (End is before start)', kind: 'err' });
    const exists = events.some(x => x.id === item.id);
    if (await save(exists ? events.map(x => (x.id === item.id ? item : x)) : [...events, item], 'Պահպանված է ✓ Saved')) setForm(EMPTY);
  }

  function edit(ev: Ev) {
    setForm({ id: ev.id, category: ev.category || 'armenia', series: ev.series || 'Other', name_hy: ev.name.hy || '', name_en: ev.name.en || '', name_ru: ev.name.ru || '', venue: ev.venue || '',
      location: ev.location || '', start: ev.start, end: ev.end || '', link: ev.link || '', note: ev.note || '' });
    formRef.current?.scrollIntoView({ behavior: 'smooth' });
  }

  const f = (k: keyof typeof EMPTY) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <section>
      <h1 className="page-title">Օրացույց <small>Calendar events: Armenian and international</small></h1>
      <p className="sample-note">F1, WRC, WEC and the big drift series fill the calendar automatically. Add here Armenian events and any other event that is missing (e.g. a Russian winter drift series).</p>
      <form ref={formRef} className="admin-form" autoComplete="off" onSubmit={submit}>
        <div className="row2">
          <label>Անվանում (հայերեն) <i>Name, Armenian</i><input maxLength={160} placeholder="Դրիֆթի առաջնություն, 2-րդ փուլ" {...f('name_hy')} /></label>
          <label>Name (English)<input maxLength={160} placeholder="Armenian Drift Championship, Round 2" {...f('name_en')} /></label>
        </div>
        <label>Название <i>Name, Russian (optional; empty = English is shown)</i><input maxLength={160} placeholder="Winter Drift Battle — 1-й этап" {...f('name_ru')} /></label>
        <div className="row2">
          <label>Որտեղ <i>Calendar section</i><select {...f('category')}>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label>Շարք / տեսակ <i>Series or type (pick or type a name)</i><input list="event-types" maxLength={60} required placeholder="Winter Drift Battle" {...f('series')} /></label>
          <datalist id="event-types">{TYPES.map(x => <option key={x} value={x} />)}</datalist>
        </div>
        <div className="row2">
          <label>Սկիզբ <i>Start</i><input type="date" required {...f('start')} /></label>
          <label>Ավարտ <i>End (optional)</i><input type="date" {...f('end')} /></label>
        </div>
        <div className="row2">
          <label>Վայր <i>Venue / track</i><input maxLength={120} placeholder="Yerevan Ring / RedRing" {...f('venue')} /></label>
          <label>Քաղաք <i>City, country</i><input maxLength={120} placeholder="Yerevan, Armenia / Krasnoyarsk, Russia" {...f('location')} /></label>
        </div>
        <div className="row2">
          <label>Հղում <i>Link, e.g. Instagram post (optional)</i><input type="url" maxLength={500} placeholder="https://www.instagram.com/p/…" {...f('link')} /></label>
          <label>Նշում <i>Short note (optional)</i><input maxLength={300} placeholder="Free entry for spectators" {...f('note')} /></label>
        </div>
        <div className="admin-actions">
          <button className="btn primary" type="submit">{form.id ? <>Պահպանել <span>Save changes</span></> : <>Ավելացնել <span>Add event</span></>}</button>
          {form.id && <button className="btn ghost" type="button" onClick={() => setForm(EMPTY)}>Չեղարկել <span>Cancel</span></button>}
        </div>
      </form>

      <h2 className="admin-h2">Ցանկ <small>Events ({events.length})</small></h2>
      <div className="admin-list">
        {events.length === 0 && <p className="sample-note">Դեռ մրցումներ չկան։ Ավելացրեք առաջինը վերևի ձևով։<br />No events yet — add the first one above.</p>}
        {events.map(ev => (
          <div key={ev.id} className={`admin-item${today && (ev.end || ev.start) < today ? ' past' : ''}`}>
            <div className="admin-date">{fmtDate(ev.start)}{ev.end && ev.end !== ev.start ? ` – ${fmtDate(ev.end)}` : ''}</div>
            <div className="admin-main">
              <b>{ev.name.hy || ev.name.en}</b>{ev.name.hy && ev.name.en && <span>{ev.name.en}</span>}
              <small>{[catLabel(ev.category), ev.series, ev.venue, ev.location].filter(Boolean).join(' · ')}</small>
            </div>
            <div className="admin-btns">
              <button className="btn ghost" onClick={() => edit(ev)}>Խմբագրել</button>
              <DeleteButton onConfirm={() => save(events.filter(x => x.id !== ev.id), 'Ջնջված է ✓ Deleted')} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
