'use client';
import { useEffect, useRef, useState } from 'react';
import { api, type Status } from './shared';
import DeleteButton from './DeleteButton';
import { feedUrl, type Source, type SourceType } from '@/lib/admin-validate';

type AutoCheck = { ok: number; items: number; error: string | null; checked_at: string };
type Check = { ok: boolean; items?: number; latest?: string | null; status?: number; error?: string; title?: string; feed?: string };
const API = '/api/admin/sources';
const TYPE_LABEL: Record<SourceType, string> = { rss: 'RSS', youtube: 'YouTube', 'google-news': 'News search', instagram: 'Instagram', telegram: 'Telegram', newsletter: 'Newsletter', website: 'Website' };
const TYPE_OPTION: Record<SourceType, string> = { rss: 'Website feed (RSS)', youtube: 'YouTube channel', 'google-news': 'News search (Bing + Google News)', instagram: 'Instagram account', telegram: 'Telegram channel', newsletter: 'Email newsletter', website: 'Website (no feed)' };
const HINTS: Record<SourceType, [string, string]> = {
  rss: ['Feed link, e.g. https://site.com/feed/', 'https://site.com/feed/'],
  youtube: ['Channel feed link: https://www.youtube.com/feeds/videos.xml?channel_id=UC…', 'https://www.youtube.com/feeds/videos.xml?channel_id=UC…'],
  'google-news': ['Search words, e.g. "Drift Masters" OR "Formula Drift"', '"Drift Masters" OR "Formula Drift"'],
  instagram: ['Username without @ (business or creator account)', 'formuladrift'],
  telegram: ['Public channel username without @', 'channelname'],
  newsletter: ['Sign-up page link (we subscribe our news inbox later)', 'https://site.com/newsletter'],
  website: ['Website link (no feed — read by the AI)', 'https://site.com/news'],
};
const TESTABLE: SourceType[] = ['rss', 'youtube', 'google-news'];
const FILTERS = [['all', 'All'], ['drift', 'Drifting'], ['rally', 'Rally'], ['f1', 'Formula 1'], ['wec', 'WEC'], ['mixed', 'Mixed']] as const;
const EMPTY = { id: '', name: '', type: 'rss' as SourceType, category: 'drift' as Source['category'], address: '', lang: 'en', note: '' };

const STALE_DAYS = 60;
const staleNote = (latest?: string | null) => {
  if (!latest) return '';
  const days = Math.floor((Date.now() - new Date(latest).getTime()) / 86400e3);
  return days > STALE_DAYS ? ` · ⚠ no new posts for ${days > 400 ? `${Math.round(days / 365)} years` : `${Math.round(days / 30)} months`} (Վաղուց չի թարմացվել)` : '';
};
const checkText = (r: Check) => r.ok
  ? `✓ ${r.items} ${r.items === 1 ? 'item' : 'items'}${r.latest ? ` · latest ${new Date(r.latest).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}${staleNote(r.latest)}`
  : `✗ ${r.error || (r.status && r.status !== 200 ? `HTTP ${r.status}` : 'no feed items found')}`;
const test = (type: string, address: string, lang = 'en') =>
  api<Check>(type === 'google-news'
    ? `/api/admin/test-source?type=google-news&address=${encodeURIComponent(address)}&lang=${encodeURIComponent(lang)}`
    : `/api/admin/test-source?url=${encodeURIComponent(feedUrl(type, address, lang))}`).catch(err => ({ ok: false, error: (err as Error).message }) as Check);

export default function SourcesTab({ setStatus }: { setStatus: (s: Status) => void }) {
  const [sources, setSources] = useState<Source[]>([]);
  const [auto, setAuto] = useState<Record<string, AutoCheck>>({});
  const [form, setForm] = useState(EMPTY);
  const [filter, setFilter] = useState('all');
  const [formCheck, setFormCheck] = useState<{ text: string; kind: string } | null>(null);
  const [checks, setChecks] = useState<Record<string, Check | 'busy'>>({});
  const formRef = useRef<HTMLFormElement>(null);

  const load = () => api<{ sources: Source[]; status?: Record<string, AutoCheck> }>(API).then(d => { setSources(d.sources || []); setAuto(d.status || {}); });
  useEffect(() => { load().catch(err => setStatus({ msg: (err as Error).message, kind: 'err' })); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(next: Source[], okMsg: string) {
    try { await api(API, { method: 'PUT', body: JSON.stringify({ sources: next }) }); await load(); setStatus({ msg: okMsg, kind: 'ok' }); return true; }
    catch (err) { setStatus({ msg: (err as Error).message, kind: 'err' }); return false; }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const old = sources.find(s => s.id === form.id);
    const item: Source = {
      id: form.id || `src-${Date.now().toString(36)}`, name: form.name.trim(), type: form.type, category: form.category,
      address: form.address.trim().replace(/^@/, ''), lang: form.lang, active: old ? old.active : true,
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
    };
    if (!item.name || !item.address) return setStatus({ msg: 'Լրացրեք անվանումը և հասցեն (Name and address are required)', kind: 'err' });
    if (sources.some(s => s.id !== item.id && s.address.toLowerCase() === item.address.toLowerCase())) return setStatus({ msg: 'Այս աղբյուրն արդեն կա (This source is already in the list)', kind: 'err' });
    const next = old ? sources.map(s => (s.id === item.id ? item : s)) : [item, ...sources];
    if (await save(next, 'Պահպանված է ✓ Saved')) { setForm(EMPTY); setFormCheck(null); }
  }

  async function testForm() {
    if (!form.address.trim()) return setFormCheck({ text: 'Լրացրեք հասցեն (Enter the address)', kind: 'err' });
    setFormCheck({ text: 'Ստուգվում է… Checking…', kind: '' });
    const r = await test(form.type, form.address.trim(), form.lang);
    // The address was a normal page: switch the form to the feed it points to
    if (r.feed) setForm(f => ({ ...f, address: r.feed!, type: f.type === 'website' ? 'rss' : f.type }));
    const stale = r.ok && staleNote(r.latest);
    setFormCheck({
      text: (r.feed ? `Feed found (Գտնվեց լրահոսը) → ${r.feed} · ` : '') + checkText(r) + (r.title ? ` · “${r.title}”` : ''),
      kind: r.ok && !stale ? 'ok' : 'err',
    });
  }

  async function testRow(s: Source) {
    setChecks(c => ({ ...c, [s.id]: 'busy' }));
    const r = await test(s.type, s.address, s.lang);
    setChecks(c => ({ ...c, [s.id]: r }));
  }

  function edit(s: Source) {
    setForm({ id: s.id, name: s.name, type: s.type, category: s.category, address: s.address, lang: s.lang || 'en', note: s.note || '' });
    setFormCheck(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth' });
  }

  const f = (k: keyof typeof EMPTY) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value }) });
  const [hint, placeholder] = HINTS[form.type];
  const list = sources.filter(s => filter === 'all' || s.category === filter);

  return (
    <section>
      <h1 className="page-title">Նորությունների աղբյուրներ <small>News sources</small></h1>
      <p className="lead">Ավտոմատ համակարգը նորությունները կվերցնի միայն միացված աղբյուրներից։<br /><span className="muted-en">The automatic news system reads only the sources switched on here.</span></p>

      <form ref={formRef} className="admin-form" autoComplete="off" onSubmit={submit}>
        <div className="row3">
          <label>Անվանում <i>Name</i><input maxLength={100} required placeholder="DriftClub News" {...f('name')} /></label>
          <label>Տեսակ <i>Type</i>
            <select value={form.type} onChange={e => { setForm({ ...form, type: e.target.value as SourceType }); setFormCheck(null); }}>
              {(Object.keys(TYPE_OPTION) as SourceType[]).map(k => <option key={k} value={k}>{TYPE_OPTION[k]}</option>)}
            </select>
          </label>
          <label>Կատեգորիա <i>Category</i>
            <select {...f('category')}>
              <option value="drift">Drifting</option><option value="rally">Rally</option><option value="f1">Formula 1</option><option value="wec">WEC</option><option value="mixed">Mixed</option>
            </select>
          </label>
        </div>
        <label>Հասցե <i>{hint}</i>
          <div className="addr-row">
            <input maxLength={500} required placeholder={placeholder} {...f('address')} />
            {TESTABLE.includes(form.type) && <button className="btn ghost" type="button" onClick={testForm}>Ստուգել <span>Test</span></button>}
          </div>
        </label>
        {formCheck && <div className={`test-result ${formCheck.kind}`}>{formCheck.text}</div>}
        <div className="row3">
          <label>Լեզու <i>Language</i>
            <select {...f('lang')}><option value="en">English</option><option value="ru">Russian</option><option value="hy">Armenian</option><option value="other">Other</option></select>
          </label>
          <label className="span2">Նշում <i>Note (optional)</i><input maxLength={300} {...f('note')} /></label>
        </div>
        <div className="admin-actions">
          <button className="btn primary" type="submit">{form.id ? <>Պահպանել <span>Save changes</span></> : <>Ավելացնել <span>Add source</span></>}</button>
          {form.id && <button className="btn ghost" type="button" onClick={() => { setForm(EMPTY); setFormCheck(null); }}>Չեղարկել <span>Cancel</span></button>}
        </div>
      </form>

      <h2 className="admin-h2">Ցանկ <small>Sources ({sources.length}, {sources.filter(s => s.active).length} on)</small></h2>
      <div className="filters" role="toolbar">
        {FILTERS.map(([k, label]) => <button key={k} className={`chip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{label}</button>)}
      </div>
      <div className="admin-list">
        {list.length === 0 && <p className="sample-note">Այս կատեգորիայում աղբյուրներ չկան։ — No sources in this category.</p>}
        {list.map(s => {
          const c = checks[s.id];
          return (
            <div key={s.id} className={`admin-item src-item${s.active ? '' : ' off'}`}>
              <button className={`switch${s.active ? ' on' : ''}`} role="switch" aria-checked={s.active} aria-label={`${s.name}: ${s.active ? 'on' : 'off'}`}
                onClick={() => save(sources.map(x => (x.id === s.id ? { ...x, active: !x.active } : x)), s.active ? 'Անջատված է ✓ Switched off' : 'Միացված է ✓ Switched on')} />
              <div className="admin-main src-main">
                <b><span className="src-type">{TYPE_LABEL[s.type] || s.type}</span>{s.name}</b>
                <code>{s.address}</code>
                <small>{[s.category, s.lang, s.note].filter(Boolean).join(' · ')}</small>
                {c && c !== 'busy' && <div className={`src-check ${c.ok ? 'ok' : 'err'}`}>{checkText(c)}</div>}
                {!c && auto[s.id] && (
                  <div className={`src-check ${auto[s.id].ok ? 'ok' : 'err'}`}>
                    {auto[s.id].ok ? `✓ ${auto[s.id].items} items` : `✗ ${auto[s.id].error || 'failed'}`} · last news check {new Date(auto[s.id].checked_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </div>
                )}
              </div>
              <div className="admin-btns">
                {TESTABLE.includes(s.type) && <button className="btn ghost" onClick={() => testRow(s)} disabled={c === 'busy'}>{c === 'busy' ? '…' : 'Ստուգել'}</button>}
                <button className="btn ghost" onClick={() => edit(s)}>Խմբագրել</button>
                <DeleteButton onConfirm={() => save(sources.filter(x => x.id !== s.id), 'Ջնջված է ✓ Deleted')} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
