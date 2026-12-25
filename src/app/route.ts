import type { NextRequest } from 'next/server';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/lib/i18n';

// "/" → /hy, /en or /ru. Order: saved choice (cookie) → browser language → English.
// (A route instead of proxy.ts: proxy runs on Node.js, which is experimental on Cloudflare.)
function pickLocale(req: NextRequest): Locale {
  const saved = req.cookies.get('lang')?.value;
  if (saved && isLocale(saved)) return saved;
  const accept = (req.headers.get('accept-language') || '').toLowerCase();
  // The first of Armenian / Russian / English in the browser's list wins
  const first = accept.split(',').map(x => x.trim().slice(0, 2)).find(l => l === 'hy' || l === 'ru' || l === 'en');
  return first && isLocale(first) ? first : DEFAULT_LOCALE;
}

export function GET(req: NextRequest) {
  return new Response(null, {
    status: 307,
    headers: { Location: `/${pickLocale(req)}`, 'Cache-Control': 'private, no-store', Vary: 'Cookie, Accept-Language' },
  });
}
