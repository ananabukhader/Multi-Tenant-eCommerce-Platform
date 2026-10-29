import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { myStores, setActiveStore } from './authApi.js';
import './auth.css';

export default function StoreSwitcherPage() {
  const { user, loading, refresh } = useAuth();
  const [stores, setStores] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const multiStore = user?.role === 'merchant' && (user.storeIds?.length || 0) > 1;

  useEffect(() => {
    if (!multiStore) return;
    myStores().then((r) => setStores(r.data)).catch((e) => setError(e.message));
  }, [multiStore]);

  if (loading) return <p>Loading…</p>;
  if (!multiStore) return <Navigate to="/" replace />;

  async function choose(id) {
    setError('');
    setBusyId(id);
    try {
      await setActiveStore(id);
      await refresh();
    } catch (e) {
      setError(e.status === 404 ? 'That store is not available. It may be suspended or not part of your account.' : e.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="auth-card store-switcher">
      <h2>Switch store</h2>
      <ul>
        {stores.map((s) => {
          const current = s.id === user.storeId;
          const suspended = s.status !== 'active';
          return (
            <li key={s.id}>
              <div>
                <strong>{s.name}</strong>
                <small>{suspended ? `Suspended` : s.currency}</small>
              </div>
              {current
                ? <span className="store-current">Current</span>
                : <button type="button" disabled={suspended || busyId !== null} onClick={() => choose(s.id)}>
                    {busyId === s.id ? 'Switching…' : 'Use this store'}
                  </button>}
            </li>
          );
        })}
      </ul>
      {error && <div className="auth-error" role="alert">{error}</div>}
    </div>
  );
}
