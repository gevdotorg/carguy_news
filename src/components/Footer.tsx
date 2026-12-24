import { getT, type Locale } from '@/lib/i18n';

export default function Footer({ lang, modelCredit = false }: { lang: Locale; modelCredit?: boolean }) {
  const t = getT(lang);
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <div className="footer-brand">
          <a href="https://www.instagram.com/thecarguyarm/" target="_blank" rel="noopener">@thecarguyarm</a>
          <a href="https://www.instagram.com/dappermettuner_team/" target="_blank" rel="noopener">@dappermettuner_team</a>
          <a href={`/${lang}/privacy`}>{t('footer.privacy')}</a>
        </div>
        {modelCredit && (
          <div className="credit">
            {t('credit.model')}{' '}
            <a href="https://sketchfab.com/3d-models/free-lancia-delta-hf-integrale-evo-2-85614131e0dc4613a948472aaa935fc7" target="_blank" rel="noopener">“FREE Lancia Delta HF Integrale evo 2”</a>
            {' — '}<a href="https://sketchfab.com/begemot.988888" target="_blank" rel="noopener">TARANTULA</a>,{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>
          </div>
        )}
      </div>
    </footer>
  );
}
