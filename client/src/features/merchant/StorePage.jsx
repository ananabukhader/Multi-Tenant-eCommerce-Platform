import { useEffect, useState } from 'react';
import { getStore, saveStore } from './merchantApi.js';

const empty = { name: '', description: '', logoUrl: '', contactEmail: '', contactPhone: '' };
const orNull = (v) => (v.trim() === '' ? null : v.trim());

export default function StorePage() {
  const [store, setStore] = useState(null);
  const [form, setForm] = useState(empty);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const fill = (s) => {
    setStore(s);
    setForm({
      name: s.name || '',
      description: s.description || '',
      logoUrl: s.logoUrl || '',
      contactEmail: s.contactEmail || '',
      contactPhone: s.contactPhone || '',
    });
  };

  useEffect(() => {
    getStore()
      .then((r) => fill(r.data))
      .catch((e) => setMsg({ type: 'error', text: e.message }));
  }, []);

  const change = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await saveStore({
        name: form.name.trim(),
        description: orNull(form.description),
        logoUrl: orNull(form.logoUrl),
        contactEmail: orNull(form.contactEmail),
        contactPhone: orNull(form.contactPhone),
      });
      fill(r.data);
      setMsg({ type: 'ok', text: 'Store profile saved.' });
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (!store && !msg) return <p>Loading…</p>;
  if (!store) return <p className="m-msg m-error">{msg.text}</p>;

  return (
    <section>
      <h2>Store profile</h2>
      <p className="m-muted">
        {store.slug} · {store.currency} · status: <strong>{store.status}</strong>
      </p>
      <form className="m-form" onSubmit={submit}>
        <label>Store name
          <input value={form.name} onChange={change('name')} required maxLength={120} />
        </label>
        <label>Description
          <textarea value={form.description} onChange={change('description')} rows={4} maxLength={1000} />
        </label>
        <label>Logo URL
          <input value={form.logoUrl} onChange={change('logoUrl')} maxLength={500} />
        </label>
        <label>Contact email
          <input type="email" value={form.contactEmail} onChange={change('contactEmail')} maxLength={190} />
        </label>
        <label>Contact phone
          <input value={form.contactPhone} onChange={change('contactPhone')} maxLength={30} />
        </label>
        <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        {msg && <p className={`m-msg ${msg.type === 'ok' ? 'm-ok' : 'm-error'}`}>{msg.text}</p>}
      </form>
    </section>
  );
}