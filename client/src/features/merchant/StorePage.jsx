import { useEffect, useState } from 'react';
import { getStore, saveStore } from './merchantApi.js';

const empty = { name: '', description: '', logoUrl: '', contactEmail: '', contactPhone: '' };
const orNull = (v) => (v.trim() === '' ? null : v.trim());

const toForm = (s) => ({
  name: s.name || '',
  description: s.description || '',
  logoUrl: s.logoUrl || '',
  contactEmail: s.contactEmail || '',
  contactPhone: s.contactPhone || '',
});

function Avatar({ url, name }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);
  if (url && !broken) {
    return <img className="m-avatar" src={url} alt="" onError={() => setBroken(true)} />;
  }
  return <span className="m-avatar m-avatar-letter">{(name || '?').trim().charAt(0).toUpperCase()}</span>;
}

export default function StorePage() {
  const [store, setStore] = useState(null);
  const [saved, setSaved] = useState(empty);
  const [form, setForm] = useState(empty);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const fill = (s) => {
    setStore(s);
    const f = toForm(s);
    setSaved(f);
    setForm(f);
  };

  useEffect(() => {
    getStore()
      .then((r) => fill(r.data))
      .catch((e) => setMsg({ type: 'error', text: e.message }));
  }, []);

  const change = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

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

  if (!store && !msg) return <p className="m-muted">Loading…</p>;
  if (!store) return <p className="m-msg m-error">{msg.text}</p>;

  return (
    <section>
      <div className="m-card m-store-head">
        <Avatar url={form.logoUrl} name={form.name} />
        <div className="m-store-info">
          <h2>{form.name || 'Unnamed store'}</h2>
          <p className="m-muted">{store.slug}</p>
          <div className="m-row">
            <span className="m-chip">{store.currency}</span>
            <span className={`m-chip ${store.status === 'active' ? 'm-chip-ok' : 'm-chip-bad'}`}>
              {store.status === 'active' ? 'Active' : 'Suspended'}
            </span>
          </div>
        </div>
      </div>

      <form className="m-form m-card m-profile" onSubmit={submit}>
        <h3>Edit profile</h3>
        <label>Store name
          <input value={form.name} onChange={change('name')} required maxLength={120} />
        </label>
        <label>Description
          <textarea value={form.description} onChange={change('description')} rows={4} maxLength={1000} />
          <span className="m-counter">{form.description.length} / 1000</span>
        </label>
        <label>Logo URL
          <input value={form.logoUrl} onChange={change('logoUrl')} maxLength={500} placeholder="https://…" />
        </label>
        <div className="m-grid2">
          <label>Contact email
            <input type="email" value={form.contactEmail} onChange={change('contactEmail')} maxLength={190} />
          </label>
          <label>Contact phone
            <input value={form.contactPhone} onChange={change('contactPhone')} maxLength={30} />
          </label>
        </div>
        <div className="m-row">
          <button type="submit" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save changes'}</button>
          {dirty && !busy && <span className="m-muted">You have unsaved changes.</span>}
        </div>
        {msg && <p className={`m-msg ${msg.type === 'ok' ? 'm-ok' : 'm-error'}`}>{msg.text}</p>}
      </form>
    </section>
  );
}