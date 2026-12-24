'use client';
import { useEffect, useState } from 'react';
import { TELEGRAM_BOT } from '@/lib/config';
import type { Locale } from '@/lib/i18n';

type Cat = { key: 'drift' | 'rally' | 'f1'; name: string; desc: string };
type Labels = Record<'telegram' | 'push' | 'tgSoon' | 'pushSoon' | 'pushOn' | 'pushOff' | 'pushOffDone' | 'pushDenied' | 'pushUnsupported' | 'pushIos' | 'pushError', string>;

const b64ToBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const post = (body: object) => fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export default function Subscribe({ cats, labels, lang }: { cats: Cat[]; labels: Labels; lang: Locale }) {
  const [note, setNote] = useState('');
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  // Already subscribed in this browser?
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistration('/').then(reg => reg?.pushManager.getSubscription()).then(sub => { if (sub) setOn(true); }).catch(() => {});
  }, []);

  async function turnOn() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      return setNote(ios ? labels.pushIos : labels.pushUnsupported);
    }
    setBusy(true);
    try {
      const { key } = (await (await fetch('/api/push')).json()) as { key?: string };
      if (!key) return setNote(labels.pushSoon);
      if ((await Notification.requestPermission()) !== 'granted') return setNote(labels.pushDenied);
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
      const res = await post({ action: 'subscribe', endpoint: sub.endpoint, lang });
      if (!res.ok) throw new Error();
      setOn(true);
      setNote(labels.pushOn);
    } catch {
      setNote(labels.pushError);
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const sub = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
      if (sub) { await post({ action: 'unsubscribe', endpoint: sub.endpoint }); await sub.unsubscribe(); }
      setOn(false);
      setNote(labels.pushOffDone);
    } catch {
      setNote(labels.pushError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="cat-grid">
        {cats.map(c => (
          <div className="cat-card" key={c.key}>
            <div className={`cat-art art-${c.key}`}><span>{c.name}</span></div>
            <p>{c.desc}</p>
            {TELEGRAM_BOT ? (
              <a className="btn tg" href={`https://t.me/${TELEGRAM_BOT}?start=${c.key}-${lang}`} target="_blank" rel="noopener">
                <span className="tg-ico" /><span>{labels.telegram}</span>
              </a>
            ) : (
              <button className="btn tg" type="button" onClick={() => setNote(labels.tgSoon)}>
                <span className="tg-ico" /><span>{labels.telegram}</span>
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="push-row">
        <button className="btn ghost" type="button" disabled={busy} onClick={on ? turnOff : turnOn} aria-pressed={on}>
          <span className="bell" /><span>{on ? labels.pushOff : labels.push}</span>
        </button>
        <span className="push-note" role="status">{note}</span>
      </div>
    </>
  );
}
