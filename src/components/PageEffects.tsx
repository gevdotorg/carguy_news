'use client';
import { useEffect } from 'react';

// Sections fade up as they scroll into view; the hero headline drifts up and fades.
export default function PageEffects() {
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const reveals = document.querySelectorAll('.reveal');
    let io: IntersectionObserver | undefined;
    if (reduce || !('IntersectionObserver' in window)) reveals.forEach(el => el.classList.add('in'));
    else {
      io = new IntersectionObserver(entries => entries.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add('in'); io!.unobserve(en.target); }
      }), { threshold: 0.12 });
      reveals.forEach(el => io!.observe(el));
    }

    const intro = document.getElementById('heroIntro');
    const hero = document.getElementById('hero');
    let ticking = false;
    const onScroll = () => {
      if (ticking || !intro || !hero) return;
      ticking = true;
      requestAnimationFrame(() => {
        const p = Math.min(1, scrollY / (hero.offsetHeight * 0.6));
        intro.style.opacity = String(1 - p);
        intro.style.translate = `0 ${-p * 40}px`;
        ticking = false;
      });
    };
    if (!reduce) addEventListener('scroll', onScroll, { passive: true });
    return () => { io?.disconnect(); removeEventListener('scroll', onScroll); };
  }, []);
  return null;
}
