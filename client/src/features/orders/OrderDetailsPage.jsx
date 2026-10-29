import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../core/api.js';
import { ArrowLeft, Banknote, MapPin, Package, Store } from 'lucide-react';
import './orders.css';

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
    <section className="sq-orders" aria-busy={loading || busy}>
      <Link className="sq-orders-back" to="/orders">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to my orders
      </Link>

      {error && (
        <div className="sq-orders-alert" role="alert">
          {error}
        </div>
      )}

      {loading && (
        <p className="sq-orders-status" role="status">
          Loading order...
        </p>
      )}

      {order && (
        <>
          <h1 className="sq-orders-title">Order details</h1>
          <p className="sq-orders-number">{order.orderNumber}</p>
          <p className="sq-orders-subtitle">
            Status: <strong>{order.status}</strong>
          </p>

          <div className="sq-checkout-grid">
            <div className="sq-orders-stack">
              <section className="sq-orders-card">
                <h2>
                  <Store size={19} aria-hidden="true" />
                  {order.store.name}
                </h2>

                <ul className="sq-orders-lines">
                  {order.items.map((item) => (
                    <li
                      className="sq-orders-line"
                      key={item.productId}
                    >
                      <span className="sq-orders-line-art">
                        <Package size={22} aria-hidden="true" />
                      </span>
                      <div className="sq-orders-line-name">
                        {item.title}
                        <small>
                          {item.quantity} × {item.unitPrice}
                          {' '}{order.currency}
                        </small>
                      </div>
                      <span className="sq-orders-line-price">
                        {item.lineTotal} {order.currency}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="sq-orders-card">
                <h2>
                  <MapPin size={19} aria-hidden="true" />
                  Delivery details
                </h2>
                <p className="sq-orders-subtitle">
                  {order.shipping.city}, {order.shipping.country}
                </p>
              </section>

              <section className="sq-orders-card">
                <h2>
                  <Banknote size={19} aria-hidden="true" />
                  Payment
                </h2>
                <p className="sq-orders-subtitle">
                  {order.payment
                    ? `${order.payment.provider === 'cod'
                        ? 'Cash on delivery'
                        : order.payment.provider} (${order.payment.status})`
                    : 'No payment record'}
                </p>
              </section>
            </div>

            <aside className="sq-orders-card sq-orders-summary">
              <h2>Order summary</h2>

              <div className="sq-orders-row">
                <span>Items</span>
                <strong>{order.itemCount}</strong>
              </div>
              <div className="sq-orders-row">
                <span>Subtotal</span>
                <strong>
                  {order.subtotal} {order.currency}
                </strong>
              </div>
              <div className="sq-orders-row">
                <span>Shipping</span>
                <strong>
                  {order.shippingFee} {order.currency}
                </strong>
              </div>
              <div className="sq-orders-row">
                <span>Discount</span>
                <strong>
                  {order.discount} {order.currency}
                </strong>
              </div>
              <div className="sq-orders-row sq-orders-total">
                <span>Total</span>
                <strong>{order.total} {order.currency}</strong>
              </div>

              <p className="sq-orders-note">
                Placed on{' '}
                <time dateTime={order.createdAt}>
                  {new Date(order.createdAt).toLocaleString()}
                </time>
              </p>

              {order.status === 'pending' && (
                <>
                  <button
                    className="sq-orders-primary"
                    type="button"
                    onClick={cancelOrder}
                    disabled={busy}
                  >
                    {busy ? 'Cancelling...' : 'Cancel order'}
                  </button>
                  <p className="sq-orders-note">
                    You can cancel your order while it is pending.
                  </p>
                </>
              )}

              {order.status === 'cancelled' && (
                <p className="sq-orders-note">
                  This order has been cancelled.
                </p>
              )}
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
