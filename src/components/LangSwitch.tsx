'use client';
import { usePathname } from 'next/navigation';
import { LOCALE_LABEL, LOCALES, type Locale } from '@/lib/i18n';

// ՀԱՅ · EN · РУ: links to the same page in each language, and remembers the choice.
// A full page load (not client navigation): the whole document changes language, and the
// theme script in <head> runs again.
export default function LangSwitch({ lang, label }: { lang: Locale; label: string }) {
  const pathname = usePathname() || `/${lang}`;
  return (
    <span className="lang-switch" role="group" aria-label={label}>
      {LOCALES.map(l => l === lang
        ? <span key={l} className="lang-btn on" aria-current="true">{LOCALE_LABEL[l]}</span>
        : (
          <a
            key={l}
            className="lang-btn"
            href={pathname.replace(/^\/(hy|en|ru)(?=\/|$)/, `/${l}`)}
            hrefLang={l}
            lang={l}
            onClick={() => { document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; }}
          >
            {LOCALE_LABEL[l]}
          </a>
        ))}
    </span>
  );
}
