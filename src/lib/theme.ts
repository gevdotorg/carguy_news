// Theme helpers (browser only). Dark mode = car lights on.
export const THEME_EVENT = 'themechange';

export const isDark = () => document.documentElement.classList.contains('dark');

export function setDark(on: boolean) {
  document.documentElement.classList.toggle('dark', on);
  try { localStorage.setItem('theme', on ? 'dark' : 'light'); } catch { /* storage blocked */ }
  document.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { dark: on } }));
}

/** Runs in <head> before the first paint, so the saved theme never flashes. */
export const THEME_SCRIPT = `(function(){try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}})()`;
