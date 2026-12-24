// Site theme. Loaded in <head> so the saved theme applies before first paint.
// Light mode = car lights off, dark mode = car lights on.
(function () {
  const root = document.documentElement;
  let dark = false;
  try { dark = localStorage.getItem('theme') === 'dark'; } catch { /* storage blocked */ }
  root.classList.toggle('dark', dark);

  window.siteTheme = {
    isDark: () => root.classList.contains('dark'),
    set(on) {
      root.classList.toggle('dark', on);
      try { localStorage.setItem('theme', on ? 'dark' : 'light'); } catch { /* storage blocked */ }
      document.dispatchEvent(new CustomEvent('themechange', { detail: { dark: on } }));
    },
  };
})();
