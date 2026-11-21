import { Fragment, useCallback, useEffect, useState } from 'react';
import { getOrder, listOrders, setOrderStatus } from './merchantApi.js';

const STATUSES = ['pending', 'paid', 'fulfilled', 'shipped', 'delivered', 'cancelled', 'refunded'];
const label = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function ConfirmDialog({ title, text, confirmLabel, cancelLabel, onConfirm, onCancel }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="m-overlay" onClick={onCancel}>
      <div className="m-dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p className="m-muted">{text}</p>
        <div className="m-row m-dialog-actions">
          <button type="button" className="m-secondary" onClick={onCancel} autoFocus>{cancelLabel}</button>
          <button type="button" className="m-danger" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

function OrderDetail({ id, onChanged, onClose }) {
  const [o, setO] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(() => {
    getOrder(id).then((r) => setO(r.data)).catch((e) => setErr(e.message));
  }, [id]);
  useEffect(() => { setO(null); setErr(null); load(); }, [load]);

  const doMove = async (status) => {
    setBusy(true);
    setErr(null);
    try {
      await setOrderStatus(id, status);
      await load();
      onChanged(status);
    } catch (e) {
      setErr(e.code === 'INVALID_TRANSITION' ? 'This status change is not allowed.' : e.message);
    } finally {
      setBusy(false);
    }
  };

  const move = (status) => {
    if (status === 'cancelled') { setConfirming(true); return; }
    doMove(status);
  };

  if (!o) return <div className="m-card">{err ? <p className="m-msg m-error">{err}</p> : 'Loading…'}</div>;

  return (
    <div className="m-card">
      {confirming && (
        <ConfirmDialog
          title="Cancel this order?"
          text={`Order ${o.orderNumber} will be cancelled and its items returned to stock. This cannot be undone.`}
          confirmLabel="Yes, cancel order"
          cancelLabel="Keep order"
          onCancel={() => setConfirming(false)}
          onConfirm={() => { setConfirming(false); doMove('cancelled'); }}
        />
      )}
      <div className="m-toolbar">
        <h3>Order {o.orderNumber}</h3>
        <button type="button" className="m-secondary" onClick={onClose}>Close</button>
      </div>
      <p className="m-muted">
        {o.customer.name} · {o.customer.email} · {o.shipping.city}, {o.shipping.country}
      </p>
      <p>Status: <strong>{label(o.status)}</strong></p>
      <table className="m-table">
        <thead><tr><th>Product</th><th>Unit price</th><th>Qty</th><th>Total</th></tr></thead>
        <tbody>
          {o.items.map((i) => (
            <tr key={i.productId}><td>{i.title}</td><td>{i.unitPrice}</td><td>{i.quantity}</td><td>{i.lineTotal}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="m-muted">
        Subtotal {o.subtotal} · Shipping {o.shippingFee} · Discount {o.discount} ·{' '}
        <strong>Total {o.total} {o.currency}</strong>
      </p>
      <p className="m-muted">Payment: {o.payment ? `${o.payment.provider} (${o.payment.status})` : 'none recorded'}</p>
      {err && <p className="m-msg m-error">{err}</p>}
      <div className="m-row">
        {o.nextStatuses.length === 0 && <span className="m-muted">No further changes possible.</span>}
        {o.nextStatuses.map((s) => (
          <button
            key={s}
            type="button"
            className={s === 'cancelled' ? 'm-danger' : ''}
            disabled={busy}
            onClick={() => move(s)}
          >
            {s === 'cancelled' ? 'Cancel order' : `Mark as ${s}`}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function OrdersPage() {
  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState(null);
  const [selected, setSelected] = useState(null);

  const fetchPage = useCallback(async (cursor) => {
    setLoading(true);
    setErr(null);
    try {
      const r = await listOrders({ status, limit: 20, cursor });
      setItems((prev) => (cursor ? [...prev, ...r.data] : r.data));
      setNext(r.nextCursor);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { fetchPage(null); }, [fetchPage]);

  return (
    <section>
      <div className="m-toolbar">
        <h2>Orders</h2>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setSelected(null); }}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </div>

      {err && <p className="m-msg m-error">{err}</p>}

      <table className="m-table">
        <thead>
          <tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Date</th><th></th></tr>
        </thead>
        <tbody>
          {items.map((o) => (
            <Fragment key={o.id}>
              <tr className={selected === o.id ? 'm-open' : ''}>
                <td>{o.orderNumber}</td>
                <td>{o.customer.name}</td>
                <td>{o.itemCount}</td>
                <td>{o.total} {o.currency}</td>
                <td>{label(o.status)}</td>
                <td>{String(o.createdAt).slice(0, 10)}</td>
                <td>
                  <button type="button" onClick={() => setSelected(selected === o.id ? null : o.id)}>
                    {selected === o.id ? 'Hide' : 'View'}
                  </button>
                </td>
              </tr>
              {selected === o.id && (
                <tr className="m-detail-row">
                  <td colSpan="7">
                    <OrderDetail
                      id={o.id}
                      onChanged={(s) => setItems((prev) => prev.map((x) => (x.id === o.id ? { ...x, status: s } : x)))}
                      onClose={() => setSelected(null)}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {!loading && items.length === 0 && <tr><td colSpan="7">No orders found.</td></tr>}
        </tbody>
      </table>
      {loading && <p className="m-muted">Loading…</p>}
      {next && !loading && (
        <button type="button" className="m-secondary" onClick={() => fetchPage(next)}>Load more</button>
      )}
    </section>
  );
}