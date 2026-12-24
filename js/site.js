// Shared page behaviour: language switch, theme switch, subscribe buttons.
document.addEventListener('DOMContentLoaded', () => {
  const cfg = window.SITE_CONFIG || {};

  document.getElementById('langBtn')?.addEventListener('click', () => {
    i18n.setLang(i18n.lang === 'hy' ? 'en' : 'hy');
  });

  // Theme button on pages without the 3D car (the home page uses the car's Lights button)
  const themeBtn = document.getElementById('themeBtn');
  if (themeBtn) {
    const sync = () => themeBtn.classList.toggle('on', siteTheme.isDark());
    themeBtn.addEventListener('click', () => { siteTheme.set(!siteTheme.isDark()); sync(); });
    sync();
  }

  // Telegram: deep link opens the bot with the category already chosen
  const pushNote = document.getElementById('pushNote');
  const note = key => { if (pushNote) { pushNote.dataset.i18n = key; pushNote.textContent = i18n.t(key); } };
  document.querySelectorAll('[data-tg]').forEach(a => {
    if (cfg.telegramBot) {
      a.href = `https://t.me/${cfg.telegramBot}?start=${a.dataset.tg}`;
    } else {
      a.removeAttribute('target');
      a.addEventListener('click', e => { e.preventDefault(); note('tg.soon'); });
    }
  });

  // Browser notifications: wired up to the push service when the backend goes live
  document.getElementById('pushBtn')?.addEventListener('click', () => note('push.soon'));

  // Sections fade up gently as they come into view
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reveals = document.querySelectorAll('.reveal');
  if (reduce || !('IntersectionObserver' in window)) {
    reveals.forEach(el => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }), { threshold: 0.12 });
    reveals.forEach(el => io.observe(el));
  }

  // Hero headline drifts up and fades as you scroll into the page
  const intro = document.getElementById('heroIntro');
  const hero = document.getElementById('hero');
  if (intro && hero && !reduce) {
    let ticking = false;
    addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const p = Math.min(1, scrollY / (hero.offsetHeight * 0.6));
        intro.style.opacity = String(1 - p);
        intro.style.translate = `0 ${-p * 40}px`;
        ticking = false;
      });
    }, { passive: true });
  }
});
