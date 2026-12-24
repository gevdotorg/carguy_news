'use client';
import { useState } from 'react';
import { TELEGRAM_BOT } from '@/lib/config';

type Cat = { key: 'drift' | 'rally' | 'f1'; name: string; desc: string };

export default function Subscribe({ cats, labels }: { cats: Cat[]; labels: { telegram: string; push: string; tgSoon: string; pushSoon: string } }) {
  const [note, setNote] = useState('');
  return (
    <>
      <div className="cat-grid">
        {cats.map(c => (
          <div className="cat-card" key={c.key}>
            <div className={`cat-art art-${c.key}`}><span>{c.name}</span></div>
            <p>{c.desc}</p>
            {TELEGRAM_BOT ? (
              <a className="btn tg" href={`https://t.me/${TELEGRAM_BOT}?start=${c.key}`} target="_blank" rel="noopener">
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
        <button className="btn ghost" type="button" onClick={() => setNote(labels.pushSoon)}>
          <span className="bell" /><span>{labels.push}</span>
        </button>
        <span className="push-note" role="status">{note}</span>
      </div>
    </>
  );
}
