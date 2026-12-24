'use client';
import { useEffect, useState } from 'react';
import { isDark, setDark, THEME_EVENT } from '@/lib/theme';

export default function ThemeButton({ label }: { label: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(isDark());
    // Safety net: re-apply the saved theme if the <html> class was reset
    try { if (localStorage.getItem('theme') === 'dark' && !isDark()) document.documentElement.classList.add('dark'); } catch { /* storage blocked */ }
    sync();
    document.addEventListener(THEME_EVENT, sync);
    return () => document.removeEventListener(THEME_EVENT, sync);
  }, []);
  return (
    <button className={`theme-btn${on ? ' on' : ''}`} aria-label={label} title={label} aria-pressed={on} onClick={() => setDark(!isDark())}>
      <span />
    </button>
  );
}
