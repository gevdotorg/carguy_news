import { getT, type Locale } from '@/lib/i18n';

function ArmenianFlag() {
  return (
    <svg width="16" height="11" viewBox="0 0 16 11" aria-hidden="true" style={{ borderRadius: 2, flexShrink: 0 }}>
      <rect width="16" height="11" fill="#D90012" />
      <rect width="16" height="7.333" y="3.667" fill="#0033A0" />
      <rect width="16" height="3.667" y="7.333" fill="#F2A800" />
    </svg>
  );
}

export default function Footer({ lang }: { lang: Locale }) {
  const t = getT(lang);
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <div className="footer-brand">
          <a href="https://www.instagram.com/thecarguyarm/" target="_blank" rel="noopener">@thecarguyarm</a>
          <a href="https://www.instagram.com/dappermettuner_team/" target="_blank" rel="noopener">@dappermettuner_team</a>
          <a href={`/${lang}/privacy`}>{t('footer.privacy')}</a>
        </div>
        <span className="made-in"><ArmenianFlag /> {t('footer.madeIn')}</span>
      </div>
    </footer>
  );
}
