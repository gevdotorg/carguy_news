'use client';
import { usePathname } from 'next/navigation';
import type { Locale } from '@/lib/i18n';

// Links to the same page in the other language and remembers the choice.
// A full page load (not client navigation): the whole document changes language, and the
// theme script in <head> runs again.
export default function LangSwitch({ lang, label }: { lang: Locale; label: string }) {
  const pathname = usePathname() || `/${lang}`;
  const other: Locale = lang === 'hy' ? 'en' : 'hy';
  const href = pathname.replace(/^\/(hy|en)(?=\/|$)/, `/${other}`);
  return (
    <a
      className="lang-btn"
      href={href}
      hrefLang={other}
      aria-label={label}
      onClick={() => { document.cookie = `lang=${other}; path=/; max-age=31536000; samesite=lax`; }}
    >
      {other === 'hy' ? 'ՀԱՅ' : 'EN'}
    </a>
  );
}
