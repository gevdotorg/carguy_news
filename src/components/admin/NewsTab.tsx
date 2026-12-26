'use client';
import { useEffect, useRef, useState } from 'react';
import { api, type Status } from './shared';
import DeleteButton from './DeleteButton';
import StoryForm, { draftFrom, EMPTY_STORY } from './StoryForm';
import type { NewsItem } from '@/lib/types';
import type { Visitors } from '@/server/visitors';

type Run = { id: number; started_at: string; trigger: string; fetched: number; candidates: number; published: number; cost_usd: number; log: string };
type Overview = {
  setup: { claude: boolean; telegram: boolean; push: boolean; login: boolean };
  model: string; budget: number; spentToday: number; monthlyBudget: number; spentMonth: number; paused: boolean;
  subscribers: { telegram: number; push: number };
  subs: Record<'telegram' | 'push', { n: number; week: number; hy: number; en: number; ru: number } | null>;
  stories: { total: number; day: number; week: number; review: number } | null;
  sources: { active: number; total: number; failing: { name: string; error: string }[] };
  lastCheck: { started_at: string; published: number } | null;
  nextCheck: string | null; nextDigest: string;
  runs: Run[];
  job: { started: string; step: number; steps: number; trigger: string; waiting?: boolean } | null;
};

const when = (s: string) => new Date(s).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const SETUP: [keyof Overview['setup'], string][] = [
  ['claude', 'Claude (no API key)'],
  ['telegram', 'Telegram bot (no token)'],
  ['push', 'Browser notifications (no Web Push keys)'],
  ['login', 'Admin login'],
];
const clock = (s: string) => new Date(s).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Yerevan' });
function ago(s: string) {
  const m = Math.round((Date.now() - Date.parse(s)) / 60e3);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} days ago`;
}
function until(s: string) {
  const m = Math.round((Date.parse(s) - Date.now()) / 60e3);
  return m <= 5 ? 'any minute' : m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} h ${m % 60} min`;
}
const pagePath = (p: string) => p.replace(/^\/(hy|en|ru)(?=\/|$)/, '') || '/';
const pageName = (p: string) => {
  const rest = pagePath(p);
  if (rest === '/') return 'Home';
  if (rest === '/news') return 'News list';
  if (rest === '/calendar') return 'Calendar';
  if (rest === '/privacy') return 'Privacy';
  if (rest.startsWith('/news/')) return rest.slice(6).replace(/-[a-z0-9]{6,9}$/, '').replace(/-/g, ' ').slice(0, 48);
  return rest;
};

const SITES: [RegExp, string][] = [[/instagram\.com$/, 'Instagram'], [/(^|\.)t\.me$|telegram/, 'Telegram'], [/google\./, 'Google'],
  [/facebook\.com$|fb\.com$/, 'Facebook'], [/yandex\./, 'Yandex'], [/bing\.com$/, 'Bing'], [/youtube\.com$/, 'YouTube'], [/tiktok\.com$/, 'TikTok']];
const siteName = (h: string) => !h ? 'Direct / apps' : SITES.find(([re]) => re.test(h))?.[1] ?? h.replace(/^www\./, '');

/** Visitors in the last 7 days, from Cloudflare Web Analytics. */
function VisitorsPanel({ v }: { v: Visitors | null }) {
  if (!v) return <div className="visitors"><small>👀 Loading visitors…</small></div>;
  if (!v.ready) return (
    <div className="visitors off">
      <b>👀 Այցելուներ <small>Visitors</small></b>
      <small>{v.reason === 'no-token'
        ? 'Not connected yet: add the read-only Cloudflare token (CF_ANALYTICS_TOKEN).'
        : `Could not read Cloudflare Web Analytics: ${v.reason}`}</small>
    </div>
  );
  // pages: merge the three languages of the same page
  const pages = Object.values(v.pages.reduce<Record<string, { name: string; views: number }>>((m, p) => {
    const k = pagePath(p.path); (m[k] ??= { name: pageName(p.path), views: 0 }).views += p.views; return m;
  }, {})).sort((a, b) => b.views - a.views).slice(0, 5);
  const from = Object.entries(v.from.reduce<Record<string, number>>((m, r) => { const n = siteName(r.host); m[n] = (m[n] ?? 0) + r.visits; return m; }, {}))
    .map(([name, visits]) => ({ name, visits })).sort((a, b) => b.visits - a.visits).slice(0, 5);
  const max = Math.max(1, ...v.days.map(d => d.visits));
  return (
    <div className="visitors">
      <div className="visitors-head">
        <b>👀 Այցելուներ <small>Visitors</small></b>
        <span><b>{v.today.visits}</b> today · <b>{v.week.visits}</b> visits · <b>{v.week.views}</b> page views in 7 days</span>
      </div>
      <div className="visitors-grid">
        <div className="spark" title="Visits per day">
          {v.days.map(d => (
            <span key={d.date} title={`${d.date}: ${d.visits}`}>
              <i style={{ height: `${Math.max(4, (d.visits / max) * 100)}%` }} />
              <small>{new Date(d.date).toLocaleDateString('en-GB', { weekday: 'short' })}</small>
            </span>
          ))}
        </div>
        <div><small className="lbl">Top pages</small>{pages.length ? pages.map(p => <small key={p.name}>{p.name} <b>{p.views}</b></small>) : <small>—</small>}</div>
        <div><small className="lbl">Came from</small>{from.length ? from.map(r => <small key={r.name}>{r.name} <b>{r.visits}</b></small>) : <small>—</small>}</div>
        <div><small className="lbl">Countries</small>{v.countries.length ? v.countries.map(c => <small key={c.name}>{c.name} <b>{c.visits}</b></small>) : <small>—</small>}</div>
      </div>
    </div>
  );
}

function Meter({ value, max }: { value: number; max: number }) {
  const pct = Math.min(100, (value / max) * 100);
  return <span className="meter"><i style={{ width: `${pct}%` }} className={pct >= 90 ? 'hot' : pct >= 60 ? 'warm' : ''} /></span>;
}

export default function NewsTab({ setStatus }: { setStatus: (s: Status) => void }) {
  const [info, setInfo] = useState<Overview | null>(null);
  const [items, setItems] = useState<NewsItem[]>([]);
  const [pg, setPg] = useState({ page: 1, pages: 1, total: 0 });
  const [visitors, setVisitors] = useState<Visitors | null>(null);
  useEffect(() => { api<Visitors>('/api/admin/visitors').then(setVisitors).catch(() => setVisitors({ ready: false, reason: 'could not load' })); }, []);
  const [review, setReview] = useState<{ items: NewsItem[]; decided: Record<string, number> }>({ items: [], decided: {} });
  const [busy, setBusy] = useState('');
  const [openRun, setOpenRun] = useState<number | null>(null);
  const [draft, setDraft] = useState(EMPTY_STORY);
  const formRef = useRef<HTMLFormElement>(null);
  const edit = (n: NewsItem) => { setDraft(draftFrom(n)); formRef.current?.scrollIntoView({ behavior: 'smooth' }); };

  type NewsList = { items: NewsItem[]; review: typeof review; page: number; pages: number; total: number };
  const loadNews = (page = pg.page): Promise<void> => api<NewsList>(`/api/admin/news?page=${page}`).then((d): Promise<void> | void => {
    setItems(d.items || []); setReview(d.review || { items: [], decided: {} });
    setPg({ page: d.page || 1, pages: d.pages || 1, total: d.total ?? 0 });
    // the last story on the last page was deleted: show the page before it
    if (!d.items?.length && page > 1) return loadNews(page - 1);
  });
  const load = () => Promise.all([api<Overview>('/api/admin/status').then(setInfo), loadNews()])
    .catch(err => setStatus({ msg: (err as Error).message, kind: 'err' }));
  const goPage = (n: number) => loadNews(n).then(() => listRef.current?.scrollIntoView({ behavior: 'smooth' }))
    .catch(err => setStatus({ msg: (err as Error).message, kind: 'err' }));
  const listRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function action(name: string, okMsg: string) {
    setBusy(name);
    try {
      type Step = { log?: string[]; bot?: string; done?: boolean; busy?: boolean; waiting?: boolean; step?: string };
      let r = await api<Step>('/api/admin/status', { method: 'POST', body: JSON.stringify({ action: name }) });
      // The news check runs in steps (one request each); keep going until it is done
      for (let i = 0; name === 'run' && !r.done && !r.waiting && i < 40; i++) {
        setStatus({ msg: r.busy ? 'Another step is running… Սպասում…' : `${r.step || 'Working'}…`, kind: 'ok' });
        if (r.busy) await new Promise(res => setTimeout(res, 4000));
        r = await api<Step>('/api/admin/status', { method: 'POST', body: JSON.stringify({ action: 'step' }) });
      }
      setStatus({ msg: r.waiting ? 'Sent to Claude ✓ (batch mode, half price). New stories appear within about an hour; the cron finishes the check.' : name === 'telegram' && r.bot ? `${okMsg} @${r.bot}` : okMsg, kind: 'ok' });
      if (name === 'run') setOpenRun(-1);
      await load();
    } catch (err) { setStatus({ msg: (err as Error).message, kind: 'err' }); }
    setBusy('');
  }

  async function story(id: string, body: object, okMsg: string) {
    try { await api('/api/admin/news', { method: 'POST', body: JSON.stringify({ id, ...body }) }); await load(); setStatus({ msg: okMsg, kind: 'ok' }); }
    catch (err) { setStatus({ msg: (err as Error).message, kind: 'err' }); }
  }

  const runs = info?.runs || [];
  const shownRun = openRun === -1 ? runs[0]?.id : openRun;

  return (
    <section>
      <h1 className="page-title">Լուրեր <small>News</small></h1>

      {info && (
        <div className="admin-panel">
          {SETUP.some(([k]) => !info.setup[k]) && (
            <p className="setup-warn">⚠ Not set up: {SETUP.filter(([k]) => !info.setup[k]).map(([, n]) => n).join(' · ')}</p>
          )}
          <div className="setup-grid">
            <div className="setup-item">
              <b>📰 Նյութեր <small>Stories</small></b>
              <span className="big">{info.stories?.day ?? 0} <small>last 24 h</small></span>
              <small>{info.stories?.week ?? 0} this week · {info.stories?.total ?? 0} on the site</small>
              {!!info.stories?.review && <small className="warn-text">{info.stories.review} waiting for your review ↓</small>}
            </div>
            <div className="setup-item">
              <b>👥 Բաժանորդներ <small>Subscribers</small></b>
              <span className="big">{info.subscribers.telegram + info.subscribers.push} <small>total</small></span>
              <small>Telegram {info.subscribers.telegram}{info.subs.telegram?.week ? ` (+${info.subs.telegram.week} this week)` : ''} · Browser {info.subscribers.push}{info.subs.push?.week ? ` (+${info.subs.push.week})` : ''}</small>
              <small>ՀԱՅ {(info.subs.telegram?.hy ?? 0) + (info.subs.push?.hy ?? 0)} · EN {(info.subs.telegram?.en ?? 0) + (info.subs.push?.en ?? 0)} · РУ {(info.subs.telegram?.ru ?? 0) + (info.subs.push?.ru ?? 0)}</small>
            </div>
            <div className="setup-item">
              <b>💰 Claude-ի ծախս <small>AI cost</small></b>
              <span className="big">${info.spentMonth.toFixed(2)} <small>of ${info.monthlyBudget} this month</small></span>
              <Meter value={info.spentMonth} max={info.monthlyBudget} />
              <small>Today ${info.spentToday.toFixed(2)} of ${info.budget} · {info.model}</small>
            </div>
            <div className="setup-item">
              <b>⏱ Գրաֆիկ <small>Schedule</small></b>
              {info.paused
                ? <span className="big err-text">Paused</span>
                : <span className="big">{info.nextCheck ? until(info.nextCheck) : 'soon'} <small>next check</small></span>}
              <small>Last check: {info.lastCheck ? `${ago(info.lastCheck.started_at)} · ${info.lastCheck.published} new` : 'none yet'}</small>
              <small>Next digest: {clock(info.nextDigest)} ({until(info.nextDigest)})</small>
            </div>
            <div className="setup-item">
              <b>📡 Աղբյուրներ <small>Sources</small></b>
              <span className="big">{info.sources.active} <small>active of {info.sources.total}</small></span>
              {info.sources.failing.length
                ? <small className="warn-text" title={info.sources.failing.map(f => `${f.name}: ${f.error}`).join('\n')}>
                    {info.sources.failing.length} failing: {info.sources.failing.map(f => f.name).join(', ')}
                  </small>
                : <small>All working at the last check</small>}
            </div>
          </div>
          <VisitorsPanel v={visitors} />
          <div className="admin-actions">
            <button className="btn primary" disabled={!!busy} onClick={() => action('run', 'Ստուգված է ✓ News checked')}>
              {busy === 'run' ? 'Ստուգվում է… Checking…' : <>Ստուգել հիմա <span>Check news now</span></>}
            </button>
            <button className="btn ghost" disabled={!!busy} onClick={() => action(info.paused ? 'resume' : 'pause', info.paused ? 'Resumed ✓' : 'Paused ✓')}>
              {info.paused ? <>Վերսկսել <span>Resume automatic checks</span></> : <>Դադար <span>Pause automatic checks</span></>}
            </button>
            {info.setup.telegram && (
              <button className="btn ghost" disabled={!!busy} onClick={() => action('telegram', 'Bot connected ✓')}>
                Միացնել բոտը <span>Connect Telegram bot</span>
              </button>
            )}
          </div>

          <h2 className="admin-h2">Ստուգումներ <small>Recent checks (every 3 hours) and digests (09:00 · 19:00 Yerevan)</small></h2>
          <div className="admin-list runs">
            {info.job && (
              <p className="sample-note job-now">
                ⏳ Ստուգումն ընթացքում է · Check in progress — started {when(info.job.started)}, step {Math.min(info.job.step + 1, info.job.steps)} of {info.job.steps}{info.job.waiting ? ' (Claude is writing in batch mode, usually under an hour)' : info.job.step >= info.job.steps ? ' (sending notifications)' : ''}. It appears below when finished (one step every 5 minutes).
              </p>
            )}
            {runs.length === 0 && <p className="sample-note">No checks yet.</p>}
            {runs.map(r => (
              <div key={r.id} className="run">
                <button className="run-head" onClick={() => setOpenRun(shownRun === r.id ? null : r.id)} aria-expanded={shownRun === r.id}>
                  <span>{when(r.started_at)}</span>
                  <span>{r.trigger === 'digest' ? '📬 digest' : r.trigger === 'translate' ? '🇷🇺 translation' : r.trigger === 'admin' ? 'by hand' : 'automatic'}</span>
                  <span>{r.trigger === 'digest' ? `${r.candidates} stories` : `${r.candidates} new items`}</span>
                  <b>{r.trigger === 'digest' ? `${r.published} sent` : `${r.published} published`}</b>
                  <span>${(r.cost_usd || 0).toFixed(3)}</span>
                </button>
                {shownRun === r.id && <pre className="run-log">{r.log}</pre>}
              </div>
            ))}
          </div>
        </div>
      )}

      <StoryForm ref={formRef} form={draft} setForm={setDraft} setStatus={setStatus} onSaved={load} />

      {/* Possible duplicates held for review (temporary, until we have tuned the duplicate rule) */}
      <h2 className="admin-h2">Ստուգման համար <small>Review: possible duplicates ({review.items.length})</small></h2>
      <p className="sample-note">
        Claude was not sure these are new, so they are not published yet. Your decisions help us tune the rule
        {(review.decided.published || review.decided.rejected) ? <> · so far <b>{review.decided.published || 0}</b> published, <b>{review.decided.rejected || 0}</b> duplicates</> : null}.
      </p>
      <div className="admin-list">
        {review.items.length === 0 && <p className="sample-note">Nothing to review ✓</p>}
        {review.items.map(n => (
          <div key={n.id} className="admin-item review-item">
            <div className="admin-date">{when(n.date)}<br /><span className={`chip-sm cat-${n.category}`}>{n.category}</span></div>
            <div className="admin-main">
              <b>{n.title.hy}</b><span>{n.title.en}</span>
              <small className="review-why">May repeat: <q>{n.review?.of}</q> — {n.review?.reason}</small>
            </div>
            <div className="admin-btns">
              <button className="btn ghost" onClick={() => edit(n)}>Խմբագրել</button>
              <button className="btn ghost" onClick={() => story(n.id, { review: 'publish' }, 'Published ✓')}>Հրապարակել <span>Publish</span></button>
              <button className="btn primary" onClick={() => story(n.id, { review: 'publish-notify' }, 'Published and sent ✓')}>+ ծանուցել <span>& notify</span></button>
              <button className="btn ghost" onClick={() => story(n.id, { review: 'reject' }, 'Marked as duplicate ✓')}>Կրկնություն <span>Duplicate</span></button>
            </div>
          </div>
        ))}
      </div>

      <h2 className="admin-h2" ref={listRef}>Նյութեր <small>Stories ({pg.total}){pg.pages > 1 ? ` · page ${pg.page} of ${pg.pages}` : ''}</small></h2>
      <div className="admin-list">
        {items.length === 0 && <p className="sample-note">Դեռ նյութեր չկան։ The site shows sample stories until the first real one is published.</p>}
        {items.map(n => (
          <div key={n.id} className={`admin-item${n.hidden ? ' past' : ''}`}>
            <div className="admin-date">{when(n.date)}<br /><span className={`chip-sm cat-${n.category}`}>{n.category}</span></div>
            <div className="admin-main">
              <b>{n.title.hy}</b><span>{n.title.en}</span>
              <small>{n.source?.name}{n.hidden ? ' · hidden' : ''}</small>
            </div>
            <div className="admin-btns">
              <a className="btn ghost" href={`/hy/news/${n.id}`} target="_blank" rel="noopener">Դիտել</a>
              <button className="btn ghost" onClick={() => edit(n)}>Խմբագրել</button>
              {n.hidden
                ? <button className="btn ghost" onClick={() => story(n.id, { status: 'published' }, 'Shown ✓')}>Ցույց տալ</button>
                : <button className="btn ghost" onClick={() => story(n.id, { status: 'hidden' }, 'Hidden ✓')}>Թաքցնել</button>}
              <DeleteButton onConfirm={() => story(n.id, { delete: true }, 'Ջնջված է ✓ Deleted')} />
            </div>
          </div>
        ))}
      </div>
      {pg.pages > 1 && (
        <nav className="pager" aria-label="Pages">
          <button className="pager-btn" disabled={pg.page <= 1} onClick={() => goPage(pg.page - 1)}>‹ Նորերը</button>
          {Array.from({ length: pg.pages }, (_, i) => i + 1)
            .filter(n => n === 1 || n === pg.pages || Math.abs(n - pg.page) <= 2)
            .map((n, i, arr) => (
              <span key={n} style={{ display: 'contents' }}>
                {i > 0 && n - arr[i - 1] > 1 && <span className="pager-gap">…</span>}
                <button className={`pager-num${n === pg.page ? ' on' : ''}`} onClick={() => goPage(n)}>{n}</button>
              </span>
            ))}
          <button className="pager-btn" disabled={pg.page >= pg.pages} onClick={() => goPage(pg.page + 1)}>Ավելի հին ›</button>
        </nav>
      )}
    </section>
  );
}
