// Builds data/calendar.json for the website calendar.
//   npm run calendar -- [year ...]      (default: this year and next)
//
// F1: every session from the OpenF1 API (free, no key).
// Other series: src/data/calendar-extra.json (until the automatic pipeline maintains them).

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const now = new Date();
const years = process.argv.slice(2).map(Number).filter(Boolean);
if (!years.length) years.push(now.getUTCFullYear(), now.getUTCFullYear() + 1);

const sleep = ms => new Promise(r => setTimeout(r, ms));
// OpenF1 limits request rate, so wait and retry on 429
async function getJSON(url, tries = 5) {
  for (let i = 0; ; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'motorsport-calendar-builder' } });
    if (res.ok) return res.json();
    if (res.status !== 429 || i >= tries - 1) throw new Error(`${res.status} for ${url}`);
    await sleep(2000 * (i + 1));
  }
}

async function f1Events(year) {
  const meetings = await getJSON(`https://api.openf1.org/v1/meetings?year=${year}`);
  await sleep(1000);
  const sessions = await getJSON(`https://api.openf1.org/v1/sessions?year=${year}`);
  await sleep(1000);
  return meetings.map(m => ({
    id: `f1-${year}-${m.meeting_key}`,
    category: 'f1',
    series: 'Formula 1',
    name: m.meeting_name,
    venue: m.circuit_short_name,
    location: `${m.location}, ${m.country_name}`,
    start: m.date_start,
    end: m.date_end,
    cancelled: !!m.is_cancelled,
    sessions: sessions
      .filter(s => s.meeting_key === m.meeting_key)
      .sort((a, b) => a.date_start.localeCompare(b.date_start))
      .map(s => ({ name: s.session_name, start: s.date_start, end: s.date_end, cancelled: !!s.is_cancelled })),
    source: 'https://openf1.org',
  }));
}

const events = [];
for (const y of years) {
  try {
    const list = await f1Events(y);
    console.log(`F1 ${y}: ${list.length} events`);
    events.push(...list);
  } catch (err) {
    console.warn(`F1 ${y}: skipped (${err.message})`);
  }
}
const extra = JSON.parse(await readFile(join(root, 'src/data/calendar-extra.json'), 'utf8')).events;
console.log(`Other series: ${extra.length} events`);
events.push(...extra);

events.sort((a, b) => a.start.localeCompare(b.start));
await writeFile(join(root, 'src/data/calendar.json'), JSON.stringify({ updated: now.toISOString(), events }, null, 1));
console.log(`Wrote data/calendar.json (${events.length} events)`);
