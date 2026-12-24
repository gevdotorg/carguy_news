// Local preview server with a save endpoint for the admin page.
//   node tools/dev-server.mjs        → http://localhost:8765  (admin: /admin.html)
// Listens on 127.0.0.1 only, so nobody else on the network can reach it.
// After deployment, a Cloudflare Worker provides the same /api endpoint behind a login.

import { createServer } from 'node:http';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8765;
const ARMENIA = join(root, 'data/calendar-armenia.json');
const SOURCES = join(root, 'data/news-sources.json');
const SOURCE_TYPES = ['rss', 'youtube', 'google-news', 'instagram', 'telegram', 'newsletter', 'website'];
const SOURCE_CATS = ['drift', 'rally', 'f1', 'wec', 'mixed'];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.ico': 'image/x-icon', '.wasm': 'application/wasm',
};
const BLOCKED = /^\/(tools|node_modules|docs)(\/|$)|^\/[^/]+\.glb$/; // don't serve build tools or the original model files in the root

const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const str = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function cleanEvent(e, i) {
  const name = { en: str(e?.name?.en, 160), hy: str(e?.name?.hy, 160) };
  if (!name.en && !name.hy) throw new Error(`Event ${i + 1}: name is required`);
  if (!isDate(e.start)) throw new Error(`Event ${i + 1}: start date is required`);
  const end = isDate(e.end) ? e.end : e.start;
  if (end < e.start) throw new Error(`Event ${i + 1}: end date is before start date`);
  const link = str(e.link, 500);
  if (link && !/^https:\/\//.test(link)) throw new Error(`Event ${i + 1}: link must start with https://`);
  return {
    id: str(e.id, 60) || `am-${Date.now().toString(36)}-${i}`,
    category: 'armenia',
    series: str(e.series, 60),
    name,
    venue: str(e.venue, 120),
    location: str(e.location, 120),
    start: e.start,
    end,
    ...(link ? { link } : {}),
    ...(str(e.note) ? { note: str(e.note) } : {}),
  };
}

function cleanSource(x, i) {
  const name = str(x.name, 100);
  if (!name) throw new Error(`Source ${i + 1}: name is required`);
  const type = SOURCE_TYPES.includes(x.type) ? x.type : 'website';
  const address = str(x.address, 500);
  if (!address) throw new Error(`Source ${i + 1}: address is required`);
  if (['rss', 'youtube', 'website'].includes(type) && !/^https:\/\//.test(address)) throw new Error(`Source ${i + 1}: address must start with https://`);
  return {
    id: str(x.id, 60) || `src-${Date.now().toString(36)}-${i}`,
    name, type, address,
    category: SOURCE_CATS.includes(x.category) ? x.category : 'mixed',
    lang: str(x.lang, 10) || 'en',
    active: x.active !== false,
    ...(str(x.note) ? { note: str(x.note) } : {}),
  };
}

// Feed check for the admin "Test" button: public https URLs only
async function testFeed(target) {
  let u;
  try { u = new URL(target); } catch { throw new Error('Not a valid URL'); }
  if (u.protocol !== 'https:') throw new Error('Only https:// addresses can be tested');
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[)/i.test(u.hostname) || !u.hostname.includes('.')) throw new Error('Private addresses are not allowed');
  const res = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (feed check)' }, signal: AbortSignal.timeout(12000), redirect: 'follow' });
  const text = (await res.text()).slice(0, 3_000_000);
  const items = (text.match(/<item[\s>]|<entry[\s>]/g) || []).length;
  const dates = [...text.matchAll(/<(?:pubDate|published|updated)>([^<]+)</g)].map(m => new Date(m[1])).filter(d => !isNaN(d));
  const latest = dates.length ? new Date(Math.max(...dates)).toISOString() : null;
  const title = (text.match(/<title>(?:<!\[CDATA\[)?([^<\]]{1,120})/) || [])[1] || '';
  return { ok: res.ok && items > 0, status: res.status, items, latest, title: title.trim() };
}

async function readBody(req, limit = 200_000) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new Error('Too large'); chunks.push(c); }
  return Buffer.concat(chunks).toString('utf8');
}

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/armenia-events') {
      if (req.method === 'GET') return send(res, 200, await readFile(ARMENIA, 'utf8').catch(() => '{"events":[]}'));
      if (req.method === 'PUT') {
        // Same-origin check: only the admin page on this server may save
        const origin = req.headers.origin || '';
        if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return send(res, 403, { error: 'Forbidden' });
        const data = JSON.parse(await readBody(req));
        if (!Array.isArray(data.events)) throw new Error('events must be a list');
        const events = data.events.map(cleanEvent).sort((a, b) => a.start.localeCompare(b.start));
        const tmp = ARMENIA + '.tmp';
        await writeFile(tmp, JSON.stringify({ updated: new Date().toISOString(), events }, null, 1));
        await rename(tmp, ARMENIA);
        return send(res, 200, { ok: true, count: events.length });
      }
      return send(res, 405, { error: 'Method not allowed' });
    }
    if (url.pathname === '/api/news-sources') {
      if (req.method === 'GET') return send(res, 200, await readFile(SOURCES, 'utf8').catch(() => '{"sources":[]}'));
      if (req.method === 'PUT') {
        const origin = req.headers.origin || '';
        if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return send(res, 403, { error: 'Forbidden' });
        const data = JSON.parse(await readBody(req));
        if (!Array.isArray(data.sources)) throw new Error('sources must be a list');
        const sources = data.sources.map(cleanSource);
        const tmp = SOURCES + '.tmp';
        await writeFile(tmp, JSON.stringify({ updated: new Date().toISOString(), sources }, null, 1));
        await rename(tmp, SOURCES);
        return send(res, 200, { ok: true, count: sources.length });
      }
      return send(res, 405, { error: 'Method not allowed' });
    }
    if (url.pathname === '/api/test-source' && req.method === 'GET') {
      return send(res, 200, await testFeed(url.searchParams.get('url') || '').catch(err => ({ ok: false, error: err.message })));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
    let path = decodeURIComponent(url.pathname);
    if (path.endsWith('/')) path += 'index.html';
    if (BLOCKED.test(path)) return send(res, 404, 'Not found', 'text/plain');
    const file = normalize(join(root, path));
    if (!file.startsWith(root + '/')) return send(res, 403, 'Forbidden', 'text/plain');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'EISDIR') return send(res, 404, 'Not found', 'text/plain');
    return send(res, 400, { error: err.message });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Preview: http://localhost:${PORT}   Admin: http://localhost:${PORT}/admin.html`));
