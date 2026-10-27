import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api.js';

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      try {
        const result = await api('/api/orders/mine');

        if (active) {
          setOrders(result.data);
          setNextCursor(result.meta?.nextCursor ?? null);
        }
      } catch (err) {
        if (active) setError(err.message || 'Could not load orders.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadOrders();

    return () => {
      active = false;
    };
  }, []);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;

    setLoadingMore(true);
    setError('');

    try {
      const result = await api('/api/orders/mine', {
        query: { cursor: nextCursor },
      });

      setOrders((current) => [...current, ...result.data]);
      setNextCursor(result.meta?.nextCursor ?? null);
    } catch (err) {
      setError(err.message || 'Could not load more orders.');
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section>
      <h1>My orders</h1>

      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading your orders...</p>}

      {!loading && !error && orders.length === 0 && (
        <p>You have no orders yet.</p>
      )}

      {orders.map((order) => (
        <article key={order.id}>
          <h2>Order {order.orderNumber}</h2>
          <p>Store: {order.store.name}</p>
          <p>Status: {order.status}</p>
          <p>
            Total: {order.total} {order.currency}
          </p>
          <p>Items: {order.itemCount}</p>
          <Link to={`/orders/${order.id}`}>View details</Link>
        </article>
      ))}

      {nextCursor && (
        <button
          type="button"
          onClick={loadMore}
          disabled={loadingMore}
        >
          {loadingMore ? 'Loading...' : 'Load more'}
        </button>
      )}
    </section>
  );
}