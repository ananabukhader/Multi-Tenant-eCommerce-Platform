import { useState } from 'react';
import { useAuth } from '../../core/AuthContext.jsx';
import { listAccounts, setAccountActive } from './adminApi.js';
import { usePagedList } from './usePagedList.js';

export default function AccountsTable({ onChanged }) {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ q: '', role: '', active: '' });
  const { items, loading, error, hasMore, loadMore, patchItem } = usePagedList(listAccounts, filters);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState('');

  const submit = (e) => { e.preventDefault(); setFilters((f) => ({ ...f, q: search.trim() })); };
  const setFilter = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));

  async function toggle(account) {
    const next = !account.active;
    if (!next && !window.confirm(`Deactivate ${account.email}? They will be signed out immediately.`)) return;
    setBusyId(account.id);
    setActionError('');
    try {
      await setAccountActive(account.id, next);
      patchItem(account.id, { active: next });
      onChanged();
    } catch (err) {
      setActionError(`Could not update ${account.email}: ${err.message}`);
    } finally { setBusyId(null); }
  }

  return (
    <section className="admin-section">
      <h3>Accounts</h3>
      <form className="admin-filters" onSubmit={submit}>
        <input type="search" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={filters.role} onChange={setFilter('role')} aria-label="Role">
          <option value="">All roles</option>
          <option value="customer">Customers</option>
          <option value="merchant">Merchants</option>
          <option value="admin">Admins</option>
        </select>
        <select value={filters.active} onChange={setFilter('active')} aria-label="Status">
          <option value="">All statuses</option>
          <option value="true">Active</option>
          <option value="false">Deactivated</option>
        </select>
        <button type="submit">Search</button>
      </form>
      {(error || actionError) && <div className="admin-error" role="alert">{error || actionError}</div>}
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th><th>Tenant</th><th>Status</th><th>Created</th><th /></tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id}>
                <td>{a.id}</td>
                <td>{a.firstName} {a.lastName}</td>
                <td>{a.email}</td>
                <td>{a.role}</td>
                <td>{a.tenantId ?? '—'}</td>
                <td><span className={`admin-badge ${a.active ? 'active' : 'suspended'}`}>{a.active ? 'active' : 'deactivated'}</span></td>
                <td>{new Date(a.createdAt).toLocaleDateString()}</td>
                <td>
                  <button
                    className={a.active ? 'danger' : ''}
                    disabled={busyId === a.id || a.id === user?.id}
                    title={a.id === user?.id ? 'You cannot deactivate your own account' : undefined}
                    onClick={() => toggle(a)}
                  >
                    {a.active ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
            {!loading && !items.length && <tr><td colSpan={8} className="admin-muted">No accounts found.</td></tr>}
          </tbody>
        </table>
      </div>
      {loading && <p className="admin-muted">Loading…</p>}
      {hasMore && !loading && <button className="admin-more" onClick={loadMore}>Load more</button>}
    </section>
  );
}
