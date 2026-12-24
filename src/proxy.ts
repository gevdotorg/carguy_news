import { NextResponse, type NextRequest } from 'next/server';
import { LOCALES, DEFAULT_LOCALE, isLocale, type Locale } from '@/lib/i18n';

// Sends visitors without a language in the URL to /hy/... or /en/...
// Order: saved choice (cookie) → browser language → English.
function pickLocale(req: NextRequest): Locale {
  const saved = req.cookies.get('lang')?.value;
  if (saved && isLocale(saved)) return saved;
  const accept = (req.headers.get('accept-language') || '').toLowerCase();
  return /(^|,)\s*hy\b/.test(accept) ? 'hy' : DEFAULT_LOCALE;
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (LOCALES.some(l => pathname === `/${l}` || pathname.startsWith(`/${l}/`))) return;
  const url = req.nextUrl.clone();
  url.pathname = `/${pickLocale(req)}${pathname === '/' ? '' : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Skip Next internals, the API, the admin page and files with an extension (images, model, robots.txt…)
  matcher: ['/((?!_next|api|admin|.*\\.[\\w]+$).*)'],
};
