import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api.js';
import { ArrowRight, Package, ShoppingBag } from 'lucide-react';
import './orders.css';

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
    <section className="sq-orders" aria-busy={loading || loadingMore}>
      <h1 className="sq-orders-title">My orders</h1>
      <p className="sq-orders-subtitle">
        View your purchases and track each order.
      </p>

      {error && (
        <div className="sq-orders-alert" role="alert">
          {error}
        </div>
      )}

      {loading && (
        <p className="sq-orders-status" role="status">
          Loading your orders...
        </p>
      )}

      {!loading && !error && orders.length === 0 && (
        <div className="sq-orders-card sq-orders-empty">
          <ShoppingBag size={40} aria-hidden="true" />
          <h2>You have no orders yet</h2>
          <p className="sq-orders-subtitle">
            Discover independent stores and find something you love.
          </p>
          <Link className="sq-orders-primary" to="/stores">
            Browse stores
          </Link>
        </div>
      )}

      <div className="sq-orders-list">
        {orders.map((order) => (
          <article className="sq-orders-card" key={order.id}>
            <header className="sq-orders-list-header">
              <div>
                <h2 className="sq-orders-list-number">
                  <Package size={18} aria-hidden="true" />
                  {order.orderNumber}
                </h2>
                <p className="sq-orders-note">
                  Placed on{' '}
                  <time dateTime={order.createdAt}>
                    {new Date(order.createdAt).toLocaleDateString()}
                  </time>
                </p>
              </div>
              <span
                className="sq-orders-badge"
                data-status={order.status}
              >
                {order.status.charAt(0).toUpperCase() +
                  order.status.slice(1)}
              </span>
            </header>

            <dl className="sq-orders-list-meta">
              <div>
                <dt>Store</dt>
                <dd>{order.store.name}</dd>
              </div>
              <div>
                <dt>Items</dt>
                <dd>{order.itemCount}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{order.total} {order.currency}</dd>
              </div>
            </dl>

            <footer className="sq-orders-list-footer">
              <span className="sq-orders-note">
                {order.status === 'pending'
                  ? 'Awaiting store confirmation'
                  : order.status === 'cancelled'
                    ? 'This order has been cancelled'
                    : 'View details for order information'}
              </span>
              <Link
                className="sq-orders-primary"
                to={`/orders/${order.id}`}
              >
                View details
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </footer>
          </article>
        ))}
      </div>

      {nextCursor && (
        <button
          className="sq-orders-primary sq-orders-load-more"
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
