import { Fragment, useCallback, useEffect, useState } from 'react';
import { createProduct, editProduct, listProducts, lowStock, setActive, setStock } from './merchantApi.js';

const blank = { sku: '', title: '', category: '', price: '', stockQty: '0' };
const noFilters = { q: '', category: '', active: '' };

function StockCell({ product, onSave }) {
  const [v, setV] = useState(String(product.stockQty));
  useEffect(() => setV(String(product.stockQty)), [product.stockQty]);
  const dirty = v !== String(product.stockQty);
  return (
    <span className="m-stock">
      <input type="number" min="0" value={v} onChange={(e) => setV(e.target.value)} />
      {dirty && <button type="button" onClick={() => onSave(product, v)}>Save</button>}
    </span>
  );
}

export default function ProductsPage() {
  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [filters, setFilters] = useState(noFilters);
  const [applied, setApplied] = useState(noFilters);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const [editing, setEditing] = useState(null); // null | 'new' | product id
  const [form, setForm] = useState(blank);
  const [low, setLow] = useState([]);
  const [showAllLow, setShowAllLow] = useState(false);

  const fail = (e) =>
    setMsg({ type: 'error', text: e.code === 'SKU_TAKEN' ? 'This SKU is already used in your store.' : e.message });

  const fetchPage = useCallback(async (cursor) => {
    setLoading(true);
    try {
      const r = await listProducts({ ...applied, limit: 20, cursor });
      setItems((prev) => (cursor ? [...prev, ...r.data] : r.data));
      setNext(r.nextCursor);
    } catch (e) {
      fail(e);
    } finally {
      setLoading(false);
    }
  }, [applied]);

  const loadLow = useCallback(() => {
    lowStock(5).then((r) => setLow(r.data)).catch(() => {});
  }, []);

  useEffect(() => { fetchPage(null); }, [fetchPage]);
  useEffect(() => { loadLow(); }, [loadLow]);

  const replace = (p) => setItems((prev) => prev.map((x) => (x.id === p.id ? { ...x, ...p } : x)));

  const toggle = async (p) => {
    setMsg(null);
    try {
      await setActive(p.id, !p.active);
      replace({ id: p.id, active: !p.active });
      loadLow();
    } catch (e) { fail(e); }
  };

  const saveStock = async (p, value) => {
    setMsg(null);
    const n = Number(value);
    if (value === '' || !Number.isInteger(n) || n < 0) {
      setMsg({ type: 'error', text: 'Stock must be a whole number, 0 or more.' });
      return;
    }
    try {
      await setStock(p.id, n);
      replace({ id: p.id, stockQty: n });
      loadLow();
    } catch (e) { fail(e); }
  };

  const startNew = () => { setEditing('new'); setForm(blank); setMsg(null); };
  const startEdit = (p) => {
    if (editing === p.id) { setEditing(null); return; }
    setEditing(p.id);
    setForm({ sku: p.sku, title: p.title, category: p.category, price: String(p.price), stockQty: String(p.stockQty) });
    setMsg(null);
  };
  const change = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    const base = { sku: form.sku.trim(), title: form.title.trim(), category: form.category.trim(), price: Number(form.price) };
    try {
      if (editing === 'new') {
        const r = await createProduct({ ...base, stockQty: Number(form.stockQty) });
        setItems((prev) => [r.data, ...prev]);
        setMsg({ type: 'ok', text: 'Product created.' });
      } else {
        const r = await editProduct(editing, base);
        replace(r.data);
        setMsg({ type: 'ok', text: 'Product updated.' });
      }
      setEditing(null);
      loadLow();
    } catch (err) { fail(err); }
  };

  const applyFilters = (e) => { e.preventDefault(); setApplied(filters); };

  const formCard = (
    <form className="m-form m-card" onSubmit={submit}>
      <h3>{editing === 'new' ? 'New product' : 'Edit product'}</h3>
      <label>SKU<input value={form.sku} onChange={change('sku')} required maxLength={40} /></label>
      <label>Title<input value={form.title} onChange={change('title')} required maxLength={200} /></label>
      <label>Category<input value={form.category} onChange={change('category')} required maxLength={60} /></label>
      <label>Price<input type="number" step="0.01" min="0.01" value={form.price} onChange={change('price')} required /></label>
      {editing === 'new' && (
        <label>Initial stock<input type="number" min="0" value={form.stockQty} onChange={change('stockQty')} /></label>
      )}
      <div className="m-row">
        <button type="submit">Save</button>
        <button type="button" className="m-secondary" onClick={() => setEditing(null)}>Cancel</button>
      </div>
    </form>
  );

  return (
    <section>
      <div className="m-toolbar">
        <h2>Products</h2>
        <button type="button" onClick={startNew}>+ New product</button>
      </div>

      {msg && <p className={`m-msg ${msg.type === 'ok' ? 'm-ok' : 'm-error'}`}>{msg.text}</p>}

      {editing === 'new' && formCard}

      <form className="m-filters" onSubmit={applyFilters}>
        <input placeholder="Title starts with…" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        <input placeholder="Category" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })} />
        <select value={filters.active} onChange={(e) => setFilters({ ...filters, active: e.target.value })}>
          <option value="">All</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        <button type="submit">Filter</button>
        <button type="button" className="m-secondary" onClick={() => { setFilters(noFilters); setApplied(noFilters); }}>Reset</button>
      </form>

      <table className="m-table">
        <thead>
          <tr><th>SKU</th><th>Title</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <Fragment key={p.id}>
              <tr className={`${p.active ? '' : 'm-off'} ${editing === p.id ? 'm-open' : ''}`}>
                <td>{p.sku}</td>
                <td>{p.title}</td>
                <td>{p.category}</td>
                <td>{p.price}</td>
                <td><StockCell product={p} onSave={saveStock} /></td>
                <td>{p.active ? 'Active' : 'Inactive'}</td>
                <td className="m-actions">
                  <button type="button" onClick={() => startEdit(p)}>{editing === p.id ? 'Close' : 'Edit'}</button>
                  <button type="button" className="m-secondary" onClick={() => toggle(p)}>
                    {p.active ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
              {editing === p.id && (
                <tr className="m-detail-row">
                  <td colSpan="7">{formCard}</td>
                </tr>
              )}
            </Fragment>
          ))}
          {!loading && items.length === 0 && <tr><td colSpan="7">No products found.</td></tr>}
        </tbody>
      </table>
      {loading && <p className="m-muted">Loading…</p>}
      {next && !loading && (
        <button type="button" className="m-secondary" onClick={() => fetchPage(next)}>Load more</button>
      )}

      <div className="m-toolbar m-low-head">
        <h3>Low stock</h3>
        <span className="m-muted">
          {low.length === 0
            ? 'All good'
            : `${low.length} product${low.length === 1 ? '' : 's'} with 5 or fewer in stock (most urgent first)`}
        </span>
      </div>
      {low.length === 0 ? (
        <p className="m-muted">Nothing is running low.</p>
      ) : (
        <>
          <div className="m-low-grid">
            {(showAllLow ? low : low.slice(0, 6)).map((p) => (
              <div key={p.id} className={`m-low-card ${p.stockQty === 0 ? 'out' : ''}`}>
                <span className="m-low-badge">{p.stockQty === 0 ? 'Out of stock' : `${p.stockQty} left`}</span>
                <strong className="m-low-title">{p.title}</strong>
                <span className="m-muted">{p.sku}</span>
              </div>
            ))}
          </div>
          {low.length > 6 && (
            <button type="button" className="m-secondary" onClick={() => setShowAllLow(!showAllLow)}>
              {showAllLow ? 'Show less' : `Show all ${low.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}