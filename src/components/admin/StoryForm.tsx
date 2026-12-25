'use client';
import { forwardRef, useState } from 'react';
import { api, type Status } from './shared';
import type { NewsItem } from '@/lib/types';

const CATS = [['drift', 'Դրիֆթ · Drifting'], ['rally', 'Ռալի · Rally'], ['f1', 'Ֆորմուլա 1 · F1'], ['wec', 'WEC']] as const;
export const EMPTY_STORY = { id: '', category: 'drift', insider: false, title_hy: '', title_en: '', title_ru: '', summary_hy: '', summary_en: '', summary_ru: '', sourceName: '', sourceUrl: '', mediaLink: '', date: '' };
export type StoryDraft = typeof EMPTY_STORY;

const local = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export function draftFrom(n: NewsItem): StoryDraft {
  const m = n.media;
  return {
    id: n.id, category: n.category, insider: !!n.insider,
    title_hy: n.title.hy, title_en: n.title.en, title_ru: n.title.ru || '', summary_hy: n.summary.hy, summary_en: n.summary.en, summary_ru: n.summary.ru || '',
    sourceName: n.source?.name || '', sourceUrl: n.source?.url || '',
    mediaLink: m?.type === 'youtube' && m.id ? `https://www.youtube.com/watch?v=${m.id}` : m?.type === 'instagram' && m.url ? m.url : '',
    date: local(n.date),
  };
}

type Props = { form: StoryDraft; setForm: (f: StoryDraft) => void; setStatus: (s: Status) => void; onSaved: () => void };

const StoryForm = forwardRef<HTMLFormElement, Props>(function StoryForm({ form, setForm, setStatus, onSaved }, ref) {
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const f = (k: keyof StoryDraft) => ({
    value: form[k] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value }),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const save = {
        id: form.id, category: form.category, insider: form.insider,
        title: { hy: form.title_hy, en: form.title_en, ru: form.title_ru }, summary: { hy: form.summary_hy, en: form.summary_en, ru: form.summary_ru },
        sourceName: form.sourceName, sourceUrl: form.sourceUrl, mediaLink: form.mediaLink,
        date: form.date ? new Date(form.date).toISOString() : '',
      };
      const r = await api<{ notified: number; translated?: boolean }>('/api/admin/news', { method: 'POST', body: JSON.stringify({ save, notify: !form.id && notify }) });
      setStatus({ msg: `Հրապարակված է ✓ Published${r.translated ? ' · Russian translated' : ''}${r.notified ? ` · ${r.notified} notifications sent` : ''}`, kind: 'ok' });
      setForm(EMPTY_STORY);
      onSaved();
    } catch (err) {
      setStatus({ msg: (err as Error).message, kind: 'err' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={ref} className="admin-form" autoComplete="off" onSubmit={submit}>
      <h2 className="admin-h2">{form.id ? <>Խմբագրել <small>Edit story</small></> : <>Նոր նյութ <small>Write a story</small></>}</h2>
      <div className="row3">
        <label>Թեմա <i>Category</i><select {...f('category')}>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label>Ամսաթիվ <i>Date (empty = now)</i><input type="datetime-local" {...f('date')} /></label>
        <label className="check"><input type="checkbox" checked={form.insider} onChange={e => setForm({ ...form, insider: e.target.checked })} /> Ինսայդ <i>Insider</i></label>
      </div>
      <div className="row2">
        <label>Վերնագիր (հայերեն) <i>Title, Armenian</i><input maxLength={160} {...f('title_hy')} /></label>
        <label>Title (English)<input maxLength={160} {...f('title_en')} /></label>
      </div>
      <div className="row2">
        <label>Տեքստ (հայերեն) <i>Text, Armenian</i><textarea rows={5} maxLength={1200} {...f('summary_hy')} /></label>
        <label>Text (English)<textarea rows={5} maxLength={1200} {...f('summary_en')} /></label>
      </div>
      <details className="ru-fields" open={!!(form.title_ru || form.summary_ru)}>
        <summary>Ռուսերեն <i>Russian (optional: leave empty and Claude translates it)</i></summary>
        <div className="row2">
          <label>Заголовок <i>Title, Russian</i><input maxLength={160} {...f('title_ru')} /></label>
          <label>Текст <i>Text, Russian</i><textarea rows={4} maxLength={1200} {...f('summary_ru')} /></label>
        </div>
      </details>
      <p className="sample-note">Մեկ լեզուն բավական է․ այն կցուցադրվի բոլոր տարբերակներում, իսկ ռուսերենը կթարգմանվի ավտոմատ։ One language is enough: it is shown on every version of the site, and Russian is translated automatically.</p>
      <div className="row3">
        <label>Տեսանյութ / գրառում <i>YouTube or Instagram link (optional)</i><input type="url" maxLength={500} placeholder="https://www.instagram.com/p/… or a share link" {...f('mediaLink')} /></label>
        <label>Աղբյուր <i>Source link (optional)</i><input type="url" maxLength={500} placeholder="https://…" {...f('sourceUrl')} /></label>
        <label>Աղբյուրի անուն <i>Source name (optional)</i><input maxLength={100} {...f('sourceName')} /></label>
      </div>
      <div className="admin-actions">
        <button className="btn primary" type="submit" disabled={busy}>{busy ? '…' : form.id ? <>Պահպանել <span>Save changes</span></> : <>Հրապարակել <span>Publish</span></>}</button>
        {!form.id && <label className="check"><input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} /> Ծանուցել բաժանորդներին <i>Notify subscribers</i></label>}
        {form.id && <button className="btn ghost" type="button" onClick={() => setForm(EMPTY_STORY)}>Չեղարկել <span>Cancel</span></button>}
      </div>
    </form>
  );
});
export default StoryForm;
