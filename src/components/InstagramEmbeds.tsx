'use client';
import { useEffect } from 'react';

declare global { interface Window { instgrm?: { Embeds: { process(): void } } } }

// Loads Instagram's official embed script once and turns <blockquote class="instagram-media"> into posts.
export function useInstagram(deps: unknown[] = []) {
  useEffect(() => {
    if (!document.querySelector('.instagram-media')) return;
    if (window.instgrm) { window.instgrm.Embeds.process(); return; }
    if (document.getElementById('ig-embed')) return;
    const s = Object.assign(document.createElement('script'), { id: 'ig-embed', async: true, src: 'https://www.instagram.com/embed.js' });
    document.body.appendChild(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function InstagramPost({ url }: { url: string }) {
  return (
    <blockquote className="instagram-media" data-instgrm-permalink={url} data-instgrm-version="14">
      <a href={url} target="_blank" rel="noopener">View this post on Instagram</a>
    </blockquote>
  );
}

export default function InstagramLoader() {
  useInstagram();
  return null;
}
