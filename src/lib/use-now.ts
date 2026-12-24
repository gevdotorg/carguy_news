'use client';
import { useSyncExternalStore } from 'react';

// Current time, read in the browser only (null during server rendering), refreshed every minute.
let current = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) timer = setInterval(() => { current = Date.now(); listeners.forEach(l => l()); }, 60_000);
  return () => {
    listeners.delete(cb);
    if (!listeners.size && timer) { clearInterval(timer); timer = undefined; }
  };
}
const getSnapshot = () => (current ||= Date.now());
const getServerSnapshot = () => 0;

export function useNow(): Date | null {
  const ms = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return ms ? new Date(ms) : null;
}
