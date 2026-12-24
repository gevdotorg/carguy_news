// Admin page: add / edit / delete Armenian events.
// Saves through /api/armenia-events (local: tools/dev-server.mjs; online: the Cloudflare Worker behind a login).
(function () {
  const API = (window.SITE_CONFIG && SITE_CONFIG.adminApi) || '/api/armenia-events';
  const $ = id => document.getElementById(id);
  const form = $('form');
  let events = [];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = s => (s ? new Date(s + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  function status(msg, kind = 'ok') {
    const el = $('status');
    el.textContent = msg; el.className = `admin-status ${kind}`;
    if (kind === 'ok') setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 3500);
  }

  async function save() {
    const res = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Save failed (${res.status})`);
    await load();
  }

  async function load() {
    const res = await fetch(API, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Could not load events (${res.status})`);
    events = (await res.json()).events || [];
    render();
  }

  function render() {
    $('count').textContent = events.length;
    const today = new Date().toISOString().slice(0, 10);
    $('list').innerHTML = events.length ? events.map(e => `
      <div class="admin-item${(e.end || e.start) < today ? ' past' : ''}">
        <div class="admin-date">${esc(fmt(e.start))}${e.end && e.end !== e.start ? ` – ${esc(fmt(e.end))}` : ''}</div>
        <div class="admin-main">
          <b>${esc(e.name.hy || e.name.en)}</b>${e.name.hy && e.name.en ? `<span>${esc(e.name.en)}</span>` : ''}
          <small>${esc([e.series, e.venue, e.location].filter(Boolean).join(' · '))}</small>
        </div>
        <div class="admin-btns">
          <button class="btn ghost" data-edit="${esc(e.id)}">Խմբագրել</button>
          <button class="btn ghost danger" data-del="${esc(e.id)}">Ջնջել</button>
        </div>
      </div>`).join('') : '<p class="sample-note">Դեռ մրցումներ չկան։ Ավելացրեք առաջինը վերևի ձևով։ <br>No events yet — add the first one above.</p>';
  }

  function resetForm() {
    form.reset(); form.elements.eid.value = "";
    $('submitBtn').innerHTML = 'Ավելացնել <span>Add event</span>';
    $('cancelBtn').hidden = true;
  }

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = form.elements;
    const item = {
      id: f.eid.value || `am-${Date.now().toString(36)}`,
      series: f.series.value,
      name: { hy: f.name_hy.value.trim(), en: f.name_en.value.trim() },
      venue: f.venue.value.trim(), location: f.location.value.trim(),
      start: f.start.value, end: f.end.value || f.start.value,
      link: f.link.value.trim(), note: f.note.value.trim(),
    };
    if (!item.name.hy && !item.name.en) return status('Լրացրեք անվանումը (Name is required)', 'err');
    if (item.end < item.start) return status('Ավարտը չի կարող լինել սկզբից առաջ (End is before start)', 'err');
    const backup = events.slice();
    const i = events.findIndex(e => e.id === item.id);
    if (i >= 0) events[i] = item; else events.push(item);
    try { await save(); resetForm(); status('Պահպանված է ✓ Saved'); }
    catch (err) { events = backup; status(err.message, 'err'); }
  });

  $('cancelBtn').addEventListener('click', resetForm);

  $('list').addEventListener('click', async ev => {
    const edit = ev.target.closest('[data-edit]'), del = ev.target.closest('[data-del]');
    if (edit) {
      const e = events.find(x => x.id === edit.dataset.edit); if (!e) return;
      const f = form.elements;
      f.eid.value = e.id; f.series.value = e.series || 'Other';
      f.name_hy.value = e.name.hy || ''; f.name_en.value = e.name.en || '';
      f.venue.value = e.venue || ''; f.location.value = e.location || '';
      f.start.value = e.start; f.end.value = e.end || ''; f.link.value = e.link || ''; f.note.value = e.note || '';
      $('submitBtn').innerHTML = 'Պահպանել <span>Save changes</span>';
      $('cancelBtn').hidden = false;
      form.scrollIntoView({ behavior: 'smooth' });
    }
    if (del) {
      const e = events.find(x => x.id === del.dataset.del); if (!e) return;
      // Two-step delete without a browser dialog: first click arms the button
      if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = 'Հաստատե՞լ'; setTimeout(() => { del.dataset.armed = ''; del.textContent = 'Ջնջել'; }, 3000); return; }
      const backup = events.slice();
      events = events.filter(x => x.id !== e.id);
      try { await save(); status('Ջնջված է ✓ Deleted'); } catch (err) { events = backup; render(); status(err.message, 'err'); }
    }
  });

  // Theme button (site.js is not loaded on the admin page)
  $('themeBtn').addEventListener('click', () => window.siteTheme && siteTheme.set(!siteTheme.isDark()));

  load().catch(() => status('Չհաջողվեց միանալ սերվերին։ Բացեք էջը admin սերվերով (node tools/dev-server.mjs). — Could not reach the save server.', 'err'));
})();
