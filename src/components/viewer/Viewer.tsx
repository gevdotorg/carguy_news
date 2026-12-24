'use client';
import { useEffect, useRef, useState } from 'react';

// Loads three.js only in the browser, after the page is shown.
export default function Viewer({ loadingText }: { loadingText: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    import('./scene').then(({ createScene }) => {
      if (cancelled || !ref.current) return;
      cleanup = createScene(ref.current, { onProgress: setProgress, onLoaded: () => setDone(true), onError: () => setFailed(true) });
    });
    return () => { cancelled = true; cleanup?.(); };
  }, []);

  return (
    <>
      <div id="viewer" ref={ref} aria-label="Interactive 3D car" />
      <div className={`loader${done ? ' done' : ''}`}>
        <div className="loader-title">{loadingText}</div>
        <div className="bar"><i style={{ width: `${progress * 100}%` }} /></div>
        <div className="loader-msg">{failed ? 'The model could not be loaded.' : ''}</div>
      </div>
    </>
  );
}
