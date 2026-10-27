import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../core/api.js';

export default function OrderDetailsPage() {
  const { orderId } = useParams();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadOrder() {
      try {
        const { data } = await api(`/api/orders/${orderId}`);
        if (active) setOrder(data);
      } catch (err) {
        if (active) setError(err.message || 'Could not load order.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadOrder();

    return () => {
      active = false;
    };
  }, [orderId]);

  async function cancelOrder() {
    if (busy) return;
    if (!window.confirm('Cancel this order?')) return;

    setBusy(true);
    setError('');

    try {
      const { data } = await api(`/api/orders/${orderId}/cancel`, {
        method: 'POST',
      });

      setOrder(data);
    } catch (err) {
      if (!err.status || err.status >= 500) {
        setError(
          'We could not confirm the result. Refresh the order before trying again.',
        );
      } else {
        setError(err.message || 'Could not cancel order.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <Link to="/orders">Back to my orders</Link>

      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading order...</p>}

      {order && (
        <>
          <h1>Order {order.orderNumber}</h1>
          <p>Store: {order.store.name}</p>
          <p>Status: {order.status}</p>

          <h2>Items</h2>
          <ul>
            {order.items.map((item) => (
              <li key={item.productId}>
                {item.title} — {item.quantity} × {item.unitPrice}{' '}
                {order.currency} = {item.lineTotal} {order.currency}
              </li>
            ))}
          </ul>

          <p>
            Total: {order.total} {order.currency}
          </p>
          <p>
            Shipping: {order.shipping.city}, {order.shipping.country}
          </p>
          <p>
            Payment: {order.payment
              ? `${order.payment.provider} (${order.payment.status})`
              : 'No payment record'}
          </p>

          {order.status === 'pending' && (
            <button
              type="button"
              onClick={cancelOrder}
              disabled={busy}
            >
              {busy ? 'Cancelling...' : 'Cancel order'}
            </button>
          )}
        </>
      )}
    </section>
  );
}