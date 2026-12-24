'use client';
import { useState } from 'react';
import { api } from './shared';

export default function Login({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: f.get('username'), password: f.get('password') }) });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="admin-form login-form" onSubmit={submit}>
      <h1 className="page-title">Մուտք <small>Admin login</small></h1>
      <label>Անուն <i>Username</i><input name="username" autoComplete="username" required autoFocus /></label>
      <label>Գաղտնաբառ <i>Password</i><input name="password" type="password" autoComplete="current-password" required /></label>
      <div className="admin-actions">
        <button className="btn primary" type="submit" disabled={busy}>{busy ? '…' : <>Մուտք գործել <span>Sign in</span></>}</button>
      </div>
      <div className="admin-status err" role="status">{error}</div>
    </form>
  );
}
