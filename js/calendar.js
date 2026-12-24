// Race calendar page. Reads data/calendar.json (built by tools/build-calendar.mjs).
// Event: { id, category: drift|rally|f1|wec|armenia, series, name, venue, location,
//          start, end (ISO datetime or YYYY-MM-DD), cancelled?, sessions?: [{name, start, end}], source }
(function () {
  let events = [];
  let filter = 'all';
  let when = 'upcoming';
  let updated = null;

  const HY_MONTHS = ['հունվար', 'փետրվար', 'մարտ', 'ապրիլ', 'մայիս', 'հունիս', 'հուլիս', 'օգոստոս', 'սեպտեմբեր', 'հոկտեմբեր', 'նոյեմբեր', 'դեկտեմբեր'];
  const HY_MONTHS_GEN = ['հունվարի', 'փետրվարի', 'մարտի', 'ապրիլի', 'մայիսի', 'հունիսի', 'հուլիսի', 'օգոստոսի', 'սեպտեմբերի', 'հոկտեմբերի', 'նոյեմբերի', 'դեկտեմբերի'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hy = () => i18n.lang === 'hy';
  // Names can be plain text or { en, hy } (Armenian events from the admin page)
  // "Jeddah · Jeddah, Saudi Arabia" → "Jeddah, Saudi Arabia"
  const where = e => { const v = txt(e.venue), l = txt(e.location); return (v && l.toLowerCase().startsWith(v.toLowerCase()) ? [l] : [v, l]).filter(Boolean).join(' · '); };
  const txt = v => (v && typeof v === 'object' ? (hy() ? v.hy || v.en : v.en || v.hy) || '' : v || '');

  // "2027-04-09" is a calendar date (no time): keep it in local time, don't shift through UTC
  const isDateOnly = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const toDate = s => (isDateOnly(s) ? new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : new Date(s));
  const endOf = e => { const d = toDate(e.end || e.start); if (isDateOnly(e.end || e.start)) d.setHours(23, 59, 59); return d; };

  const monthName = d => (hy() ? HY_MONTHS[d.getMonth()] : d.toLocaleString('en-GB', { month: 'long' }));
  const monthShort = d => (hy() ? HY_MONTHS_GEN[d.getMonth()].slice(0, 3) : d.toLocaleString('en-GB', { month: 'short' }));
  const dayMonth = d => (hy() ? `${d.getDate()} ${HY_MONTHS_GEN[d.getMonth()]}` : d.toLocaleString('en-GB', { day: 'numeric', month: 'short' }));
  const time = d => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const weekday = d => (hy() ? ['Կիր', 'Երկ', 'Երք', 'Չրք', 'Հնգ', 'Ուրբ', 'Շբթ'][d.getDay()] : d.toLocaleString('en-GB', { weekday: 'short' }));

  // Session names from OpenF1 are English; translate the common ones
  function sessionName(n) {
    if (!hy()) return n;
    return n
      .replace(/^Sprint Qualifying$/, 'Սպրինտի որակավորում')
      .replace(/^Sprint Shootout$/, 'Սպրինտի որակավորում')
      .replace(/^Practice (\d)$/, 'Փորձնական մրցավազք $1')
      .replace(/^Qualifying$/, 'Որակավորում')
      .replace(/^Sprint$/, 'Սպրինտ')
      .replace(/^Race$/, 'Մրցավազք')
      .replace(/^Day (\d)$/, 'Օր $1');
  }

  // ---------- "Add to calendar" (.ics download) ----------
  const icsDate = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const icsDay = s => s.replace(/-/g, '');
  const icsText = s => String(s).replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  function addToCalendar(e) {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//thecarguy//race-calendar//EN', 'CALSCALE:GREGORIAN'];
    const vevent = (uid, title, start, end) => {
      lines.push('BEGIN:VEVENT', `UID:${uid}@thecarguy`, `DTSTAMP:${icsDate(new Date())}`);
      if (isDateOnly(start)) {
        const endExcl = toDate(end || start); endExcl.setDate(endExcl.getDate() + 1);
        const pad = n => String(n).padStart(2, '0');
        lines.push(`DTSTART;VALUE=DATE:${icsDay(start)}`, `DTEND;VALUE=DATE:${endExcl.getFullYear()}${pad(endExcl.getMonth() + 1)}${pad(endExcl.getDate())}`);
      } else {
        lines.push(`DTSTART:${icsDate(new Date(start))}`, `DTEND:${icsDate(new Date(end || start))}`);
      }
      lines.push(`SUMMARY:${icsText(title)}`, `LOCATION:${icsText([txt(e.venue), txt(e.location)].filter(Boolean).join(', '))}`, 'END:VEVENT');
    };
    if (e.sessions && e.sessions.length) e.sessions.forEach((s, i) => vevent(`${e.id}-${i}`, `${txt(e.name)} — ${s.name}`, s.start, s.end));
    else vevent(e.id, txt(e.name), e.start, e.end);
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${e.id}.ics` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- Rendering ----------
  function dateBlock(e) {
    const s = toDate(e.start), en = toDate(e.end || e.start);
    const same = s.toDateString() === en.toDateString();
    const sameMonth = s.getMonth() === en.getMonth();
    const days = same ? `${s.getDate()}` : sameMonth ? `${s.getDate()}–${en.getDate()}` : `${s.getDate()}–${en.getDate()}`;
    const mon = sameMonth || same ? monthShort(s) : `${monthShort(s)}–${monthShort(en)}`;
    return `<div class="cal-date"><b>${days}</b><span>${esc(mon)}</span></div>`;
  }

  function sessionsHtml(e) {
    if (!e.sessions || !e.sessions.length) return '';
    const rows = e.sessions.map(s => {
      const d = new Date(s.start);
      return `<li class="${s.cancelled ? 'cancelled' : ''}"><span>${esc(sessionName(s.name))}</span><time datetime="${esc(s.start)}">${esc(weekday(d))} ${esc(dayMonth(d))} · ${esc(time(d))}</time></li>`;
    }).join('');
    return `<details class="cal-sessions"><summary>${esc(i18n.t('cal.sessions'))} (${e.sessions.length})</summary><ul>${rows}</ul></details>`;
  }

  function eventCard(e) {
    const live = toDate(e.start) <= new Date() && endOf(e) >= new Date();
    return `<article class="cal-event${e.cancelled ? ' is-cancelled' : ''}">
      ${dateBlock(e)}
      <div class="cal-info">
        <div class="card-meta">
          <span class="chip-sm cat-${esc(e.category)}">${esc(i18n.t('cat.' + e.category))}</span>
          <span class="cal-series">${esc(txt(e.series))}${e.region ? ` · ${esc(i18n.t('region.' + e.region))}` : ''}</span>
          ${(e.leagues || []).map(l => `<span class="chip-sm sample">${esc(l)}</span>`).join('')}
          ${live ? `<span class="chip-sm live">${esc(i18n.t('cal.live'))}</span>` : ''}
          ${e.cancelled ? `<span class="chip-sm sample">${esc(i18n.t('cal.cancelled'))}</span>` : ''}
        </div>
        <h3>${esc(txt(e.name))}</h3>
        <div class="cal-where">${esc(where(e))}</div>
        ${e.note ? `<div class="cal-note">${esc(txt(e.note))}</div>` : ''}
        ${e.link ? `<a class="cal-link" href="${esc(e.link)}" target="_blank" rel="noopener">${esc(i18n.t('cal.details'))} →</a>` : ''}
        ${sessionsHtml(e)}
      </div>
      <button class="btn ghost cal-add" data-add="${esc(e.id)}" title="${esc(i18n.t('cal.add'))}">＋ <span>${esc(i18n.t('cal.add'))}</span></button>
    </article>`;
  }

  function countdown(target) {
    const ms = target - new Date();
    if (ms <= 0) return i18n.t('cal.live');
    const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5);
    return hy() ? `${d} օր ${h} ժամ` : `${d}d ${h}h`;
  }

  function render() {
    const now = new Date();
    const list = events
      .filter(e => filter === 'all' || e.category === filter)
      .filter(e => (when === 'upcoming' ? endOf(e) >= now : endOf(e) < now));
    if (when === 'past') list.reverse();

    // Next event (in the current filter)
    const next = events.filter(e => (filter === 'all' || e.category === filter) && !e.cancelled && endOf(e) >= now)[0];
    const nextEl = document.getElementById('nextUp');
    if (next && when === 'upcoming') {
      const first = next.sessions && next.sessions.length ? new Date((next.sessions.find(s => new Date(s.end || s.start) >= now) || next.sessions[0]).start) : toDate(next.start);
      nextEl.innerHTML = `<div class="next-up cat-bg-${esc(next.category)}">
        <div><div class="eyebrow">${esc(i18n.t('cal.next'))}</div><h2>${esc(txt(next.name))}</h2>
        <div class="next-where">${esc(where(next))}</div></div>
        <div class="next-count"><b>${esc(countdown(first))}</b><span>${esc(dayMonth(first))}</span></div></div>`;
    } else nextEl.innerHTML = '';

    // Group by month
    let html = '', current = '';
    for (const e of list) {
      const d = toDate(e.start);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (key !== current) { current = key; html += `<h2 class="cal-month">${esc(monthName(d))} <span>${d.getFullYear()}</span></h2>`; }
      html += eventCard(e);
    }
    document.getElementById('calList').innerHTML = html || `<p class="sample-note">${esc(i18n.t(filter === 'armenia' ? 'cal.emptyArmenia' : 'cal.empty'))}</p>`;
    if (updated) document.getElementById('calUpdated').textContent = `${i18n.t('cal.updated')} ${dayMonth(updated)}.`;
  }

  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('calFilters').addEventListener('click', e => {
      const b = e.target.closest('[data-filter]'); if (!b) return;
      filter = b.dataset.filter;
      document.querySelectorAll('#calFilters .chip').forEach(c => c.classList.toggle('on', c === b));
      render();
    });
    document.getElementById('calWhen').addEventListener('click', e => {
      const b = e.target.closest('[data-when]'); if (!b) return;
      when = b.dataset.when;
      document.querySelectorAll('#calWhen button').forEach(c => c.classList.toggle('on', c === b));
      render();
    });
    document.getElementById('calList').addEventListener('click', e => {
      const b = e.target.closest('[data-add]'); if (!b) return;
      const ev = events.find(x => x.id === b.dataset.add);
      if (ev) addToCalendar(ev);
    });
    const load = url => fetch(url, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : { events: [] })).catch(() => ({ events: [] }));
    const [data, armenia] = await Promise.all([load('data/calendar.json'), load('data/calendar-armenia.json')]);
    const local = (armenia.events || []).map(e => ({ ...e, category: 'armenia' }));
    events = [...(data.events || []), ...local].sort((a, b) => toDate(a.start) - toDate(b.start));
    updated = data.updated ? new Date(data.updated) : null;
    if (!events.length) console.error('[calendar] no events loaded');
    render();
  });
  document.addEventListener('langchange', render);
})();
