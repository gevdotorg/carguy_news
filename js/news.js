// Renders news cards from the news feed (sample file for now).
// Each item: { id, category: drift|rally|f1, insider, sample, date,
//   title: {en, hy}, summary: {en, hy}, source: {name, url},
//   media: { type: 'artwork' | 'youtube' | 'instagram', id?, url? } }
(function () {
  let items = [];
  let filter = 'all';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pick = obj => (obj && (obj[i18n.lang] || obj.en)) || '';

  function media(item) {
    const m = item.media || { type: 'artwork' };
    if (m.type === 'youtube' && m.id) {
      return `<div class="card-media video"><iframe loading="lazy" src="https://www.youtube-nocookie.com/embed/${esc(m.id)}" title="${esc(pick(item.title))}" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
    }
    if (m.type === 'instagram' && m.url) {
      return `<div class="card-media"><blockquote class="instagram-media" data-instgrm-permalink="${esc(m.url)}" data-instgrm-version="14"></blockquote></div>`;
    }
    return `<div class="card-media cat-art art-${esc(item.category)}"><span>${esc(i18n.t('cat.' + item.category))}</span></div>`;
  }

  // Browsers often lack Armenian date formatting, so month names are spelled out here.
  const HY_MONTHS = ['հունվարի', 'փետրվարի', 'մարտի', 'ապրիլի', 'մայիսի', 'հունիսի', 'հուլիսի', 'օգոստոսի', 'սեպտեմբերի', 'հոկտեմբերի', 'նոյեմբերի', 'դեկտեմբերի'];
  function formatDate(d) {
    if (i18n.lang === 'hy') return `${d.getDate()} ${HY_MONTHS[d.getMonth()]}`;
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(d);
  }

  function card(item) {
    const date = formatDate(new Date(item.date));
    const badges = [
      `<span class="chip-sm cat-${esc(item.category)}">${esc(i18n.t('cat.' + item.category))}</span>`,
      item.insider ? `<span class="chip-sm insider">${esc(i18n.t('badge.insider'))}</span>` : '',
      item.sample ? `<span class="chip-sm sample">${esc(i18n.t('badge.sample'))}</span>` : '',
    ].join('');
    const src = item.source && item.source.url
      ? `<a class="source" href="${esc(item.source.url)}" target="_blank" rel="noopener">${esc(i18n.t('card.source', { s: item.source.name }))} ↗</a>`
      : '';
    return `<article class="news-card">
      ${media(item)}
      <div class="card-body">
        <div class="card-meta">${badges}<time datetime="${esc(item.date)}">${esc(date)}</time></div>
        <h3>${esc(pick(item.title))}</h3>
        <p>${esc(pick(item.summary))}</p>
        ${src}
      </div>
    </article>`;
  }

  function render() {
    document.querySelectorAll('#latestNews, #allNews').forEach(el => {
      const limit = Number(el.dataset.limit) || Infinity;
      const list = items
        .filter(i => el.id !== 'allNews' || filter === 'all' || i.category === filter)
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, limit);
      const sampleNote = items.some(i => i.sample) ? `<p class="sample-note">${esc(i18n.t('news.sample'))}</p>` : '';
      el.innerHTML = sampleNote + list.map(card).join('');
    });
    if (window.instgrm) window.instgrm.Embeds.process();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('filters')?.addEventListener('click', e => {
      const b = e.target.closest('[data-filter]');
      if (!b) return;
      filter = b.dataset.filter;
      document.querySelectorAll('#filters .chip').forEach(c => c.classList.toggle('on', c === b));
      render();
    });
    try {
      const res = await fetch((window.SITE_CONFIG || {}).newsUrl || 'data/news.json', { cache: 'no-cache' });
      items = (await res.json()).items || [];
    } catch (err) {
      console.error('[news] could not load the feed', err);
    }
    render();
  });
  document.addEventListener('langchange', render);
})();
