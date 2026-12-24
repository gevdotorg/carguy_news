'use client';
import { useEffect, useState } from 'react';

// Two-step delete without a browser dialog: the first click asks, the second deletes.
export default function DeleteButton({ onConfirm }: { onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const id = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(id); }, [armed]);
  return (
    <button className="btn ghost danger" onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? 'Հաստատե՞լ' : 'Ջնջել'}
    </button>
  );
}
