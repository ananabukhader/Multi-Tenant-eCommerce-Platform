import { useState } from 'react';
import { listStores, setStoreStatus } from './adminApi.js';
import { usePagedList } from './usePagedList.js';

export default function StoresTable({ onChanged }) {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ q: '', status: '' });
  const { items, loading, error, hasMore, loadMore, patchItem } = usePagedList(listStores, filters);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState('');

  const submit = (e) => { e.preventDefault(); setFilters((f) => ({ ...f, q: search.trim() })); };

  async function toggle(store) {
    const next = store.status === 'active' ? 'suspended' : 'active';
    if (next === 'suspended' && !window.confirm(`Suspend "${store.name}"? It will disappear from the shop and search.`)) return;
    setBusyId(store.id);
    setActionError('');
    try {
      await setStoreStatus(store.id, next);
      patchItem(store.id, { status: next });
      onChanged();
    } catch (err) {
      setActionError(`Could not update "${store.name}": ${err.message}`);
    } finally { setBusyId(null); }
  }

  return (
    <section className="admin-section">
      <h3>Stores</h3>
      <form className="admin-filters" onSubmit={submit}>
        <input type="search" placeholder="Search store, slug or tenant" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} aria-label="Status">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <button type="submit">Search</button>
      </form>
      {(error || actionError) && <div className="admin-error" role="alert">{error || actionError}</div>}
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>ID</th><th>Store</th><th>Tenant</th><th>Plan</th><th>Status</th><th>Created</th><th /></tr>
          </thead>
          <tbody>
            {items.map((s) => (
              <tr key={s.id}>
                <td>{s.id}</td>
                <td>{s.name}<div className="admin-muted">{s.slug}</div></td>
                <td>{s.tenant.name}</td>
                <td>{s.tenant.plan}</td>
                <td><span className={`admin-badge ${s.status}`}>{s.status}</span></td>
                <td>{new Date(s.createdAt).toLocaleDateString()}</td>
                <td>
                  <button className={s.status === 'active' ? 'danger' : ''} disabled={busyId === s.id} onClick={() => toggle(s)}>
                    {s.status === 'active' ? 'Suspend' : 'Reactivate'}
                  </button>
                </td>
              </tr>
            ))}
            {!loading && !items.length && <tr><td colSpan={7} className="admin-muted">No stores found.</td></tr>}
          </tbody>
        </table>
      </div>
      {loading && <p className="admin-muted">Loading…</p>}
      {hasMore && !loading && <button className="admin-more" onClick={loadMore}>Load more</button>}
    </section>
  );
}
