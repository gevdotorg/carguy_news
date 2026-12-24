// Admin page: tabs + news sources list (data/news-sources.json via /api/news-sources).
(function () {
  const API = '/api/news-sources';
  const $ = id => document.getElementById(id);
  const form = $('srcForm');
  let sources = [];
  let filter = 'all';
  const checks = {}; // id -> last test result (not saved)

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPE_LABEL = { rss: 'RSS', youtube: 'YouTube', 'google-news': 'Google News', instagram: 'Instagram', telegram: 'Telegram', newsletter: 'Newsletter', website: 'Website' };
  const HINTS = {
    rss: ['Feed link, e.g. https://site.com/feed/', 'https://site.com/feed/'],
    youtube: ['Channel feed link: https://www.youtube.com/feeds/videos.xml?channel_id=UC…', 'https://www.youtube.com/feeds/videos.xml?channel_id=UC…'],
    'google-news': ['Search words, e.g. "Drift Masters" OR "Formula Drift"', '"Drift Masters" OR "Formula Drift"'],
    instagram: ['Username without @ (business or creator account)', 'formuladrift'],
    telegram: ['Public channel username without @', 'channelname'],
    newsletter: ['Sign-up page link (we subscribe our news inbox later)', 'https://site.com/newsletter'],
    website: ['Website link (no feed — read by the AI)', 'https://site.com/news'],
  };
  const TESTABLE = ['rss', 'youtube', 'google-news'];
  // What the Test button actually fetches for each type
  function feedUrl(type, address) {
    if (type === 'google-news') return `https://news.google.com/rss/search?q=${encodeURIComponent(address)}&hl=en-US&gl=US&ceid=US:en`;
    return address;
  }

  function status(msg, kind = 'ok') {
    const el = $('status');
    el.textContent = msg; el.className = `admin-status ${kind}`;
    if (kind === 'ok') setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 3500);
  }

  // ---------- Tabs ----------
  function showTab(name) {
    document.querySelectorAll('.admin-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    $('tab-events').hidden = name !== 'events';
    $('tab-sources').hidden = name !== 'sources';
    $('status').textContent = '';
    history.replaceState(null, '', name === 'sources' ? '#sources' : '#');
  }
  document.querySelector('.admin-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
  if (location.hash === '#sources') showTab('sources');

  // ---------- Data ----------
  async function load() {
    const res = await fetch(API, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Could not load sources (${res.status})`);
    sources = (await res.json()).sources || [];
    render();
  }
  async function save() {
    const res = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sources }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Save failed (${res.status})`);
    await load();
  }
  async function test(type, address) {
    const res = await fetch(`/api/test-source?url=${encodeURIComponent(feedUrl(type, address))}`);
    return res.json();
  }
  const checkText = r => (r.ok
    ? `✓ ${r.items} ${r.items === 1 ? 'item' : 'items'}${r.latest ? ` · latest ${new Date(r.latest).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}`
    : `✗ ${r.error || (r.status && r.status !== 200 ? `HTTP ${r.status}` : 'no feed items found')}`);

  // ---------- Rendering ----------
  function render() {
    $('srcCount').textContent = sources.length;
    $('srcActive').textContent = sources.filter(s => s.active).length;
    const list = sources.filter(s => filter === 'all' || s.category === filter);
    $('srcList').innerHTML = list.length ? list.map(s => {
      const c = checks[s.id];
      return `<div class="admin-item src-item${s.active ? '' : ' off'}">
        <button class="switch${s.active ? ' on' : ''}" data-toggle="${esc(s.id)}" role="switch" aria-checked="${s.active}" title="${s.active ? 'On — click to switch off' : 'Off — click to switch on'}"></button>
        <div class="admin-main src-main">
          <b><span class="src-type">${esc(TYPE_LABEL[s.type] || s.type)}</span>${esc(s.name)}</b>
          <code>${esc(s.address)}</code>
          <small>${esc([s.category, s.lang, s.note].filter(Boolean).join(' · '))}</small>
          ${c ? `<div class="src-check ${c.ok ? 'ok' : 'err'}">${esc(checkText(c))}</div>` : ''}
        </div>
        <div class="admin-btns">
          ${TESTABLE.includes(s.type) ? `<button class="btn ghost" data-test="${esc(s.id)}">Ստուգել</button>` : ''}
          <button class="btn ghost" data-edit="${esc(s.id)}">Խմբագրել</button>
          <button class="btn ghost danger" data-del="${esc(s.id)}">Ջնջել</button>
        </div>
      </div>`;
    }).join('') : '<p class="sample-note">Այս կատեգորիայում աղբյուրներ չկան։ — No sources in this category.</p>';
  }

  function setHint() {
    const [hint, ph] = HINTS[form.elements.type.value] || HINTS.rss;
    $('addrHint').textContent = hint; form.elements.address.placeholder = ph;
    $('testBtn').hidden = !TESTABLE.includes(form.elements.type.value);
    $('testResult').textContent = '';
  }
  function resetForm() {
    form.reset(); form.elements.sid.value = '';
    $('srcSubmit').innerHTML = 'Ավելացնել <span>Add source</span>';
    $('srcCancel').hidden = true;
    setHint();
  }

  // ---------- Events ----------
  form.elements.type.addEventListener('change', setHint);
  $('srcCancel').addEventListener('click', resetForm);

  $('testBtn').addEventListener('click', async () => {
    const f = form.elements, out = $('testResult');
    if (!f.address.value.trim()) { out.className = 'test-result err'; out.textContent = 'Լրացրեք հասցեն (Enter the address)'; return; }
    out.className = 'test-result'; out.textContent = 'Ստուգվում է… Checking…';
    const r = await test(f.type.value, f.address.value.trim()).catch(() => ({ ok: false, error: 'Server not reachable' }));
    out.className = `test-result ${r.ok ? 'ok' : 'err'}`;
    out.textContent = checkText(r) + (r.title ? ` · “${r.title}”` : '');
  });

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = form.elements;
    const old = sources.find(s => s.id === f.sid.value);
    const item = {
      id: f.sid.value || `src-${Date.now().toString(36)}`,
      name: f.name.value.trim(), type: f.type.value, category: f.category.value,
      address: f.address.value.trim().replace(/^@/, ''), lang: f.lang.value, note: f.note.value.trim(),
      active: old ? old.active : true,
    };
    if (!item.name || !item.address) return status('Լրացրեք անվանումը և հասցեն (Name and address are required)', 'err');
    if (sources.some(s => s.id !== item.id && s.address.toLowerCase() === item.address.toLowerCase())) return status('Այս աղբյուրն արդեն կա (This source is already in the list)', 'err');
    const backup = sources.slice();
    const i = sources.findIndex(s => s.id === item.id);
    if (i >= 0) sources[i] = item; else sources.unshift(item);
    try { await save(); resetForm(); status('Պահպանված է ✓ Saved'); }
    catch (err) { sources = backup; status(err.message, 'err'); }
  });

  $('srcFilters').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    filter = b.dataset.f;
    document.querySelectorAll('#srcFilters .chip').forEach(c => c.classList.toggle('on', c === b));
    render();
  });

  $('srcList').addEventListener('click', async ev => {
    const t = ev.target.closest('[data-toggle],[data-test],[data-edit],[data-del]'); if (!t) return;
    const id = t.dataset.toggle || t.dataset.test || t.dataset.edit || t.dataset.del;
    const s = sources.find(x => x.id === id); if (!s) return;

    if (t.dataset.toggle) {
      s.active = !s.active;
      try { await save(); status(s.active ? 'Միացված է ✓ Switched on' : 'Անջատված է ✓ Switched off'); }
      catch (err) { s.active = !s.active; render(); status(err.message, 'err'); }
    } else if (t.dataset.test) {
      t.textContent = '…';
      checks[id] = await test(s.type, s.address).catch(() => ({ ok: false, error: 'Server not reachable' }));
      render();
    } else if (t.dataset.edit) {
      const f = form.elements;
      f.sid.value = s.id; f.name.value = s.name; f.type.value = s.type; setHint();
      f.category.value = s.category; f.address.value = s.address; f.lang.value = s.lang || 'en'; f.note.value = s.note || '';
      $('srcSubmit').innerHTML = 'Պահպանել <span>Save changes</span>';
      $('srcCancel').hidden = false;
      form.scrollIntoView({ behavior: 'smooth' });
    } else if (t.dataset.del) {
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Հաստատե՞լ'; setTimeout(() => { t.dataset.armed = ''; t.textContent = 'Ջնջել'; }, 3000); return; }
      const backup = sources.slice();
      sources = sources.filter(x => x.id !== id);
      try { await save(); status('Ջնջված է ✓ Deleted'); } catch (err) { sources = backup; render(); status(err.message, 'err'); }
    }
  });

  setHint();
  load().catch(err => status(err.message, 'err'));
})();
