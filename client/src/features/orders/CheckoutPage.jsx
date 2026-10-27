import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../core/api.js';

export default function CheckoutPage() {
  const { storeId } = useParams();

  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);

  const [city, setCity] = useState('');
  const [countryCode, setCountryCode] = useState('PS');
  const [phone, setPhone] = useState('');

  useEffect(() => {
    let active = true;

    async function loadCart() {
      try {
        const { data } = await api('/api/cart');
        const selectedStore = data.stores.find(
          (item) => String(item.storeId) === storeId,
        );

        if (active) setStore(selectedStore ?? null);
      } catch (err) {
        if (active) setError(err.message || 'Could not load your cart.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCart();

    return () => {
      active = false;
    };
  }, [storeId]);

  async function placeOrder(event) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      const { data } = await api('/api/orders', {
        method: 'POST',
        body: {
          storeId: Number(storeId),
          shipping: {
            city,
            countryCode,
            phone,
          },
        },
      });

      setOrder(data);
    } catch (err) {
      if (!err.status || err.status >= 500) {
        setError(
          'We could not confirm the result. Check My orders before trying again.',
        );
      } else {
        setError(err.message || 'Could not place your order.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (order) {
    return (
      <section>
        <h1>Order placed</h1>
        <p>Order number: {order.orderNumber}</p>
        <p>
          Total: {order.total} {order.currency}
        </p>
        <Link to="/orders">View my orders</Link>
      </section>
    );
  }

  return (
    <section>
      <h1>Checkout</h1>

      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading your cart...</p>}

      {!loading && !store && (
        <>
          <p>No items were found for this store.</p>
          <Link to="/cart">Return to cart</Link>
        </>
      )}

      {!loading && store && (
        <>
          <h2>{store.storeName}</h2>

          <ul>
            {store.items.map((item) => (
              <li key={item.productId}>
                {item.title} — {item.quantity} × {item.price}{' '}
                {store.currency}
              </li>
            ))}
          </ul>

          <p>
            Subtotal: {store.subtotal} {store.currency}
          </p>

          <form onSubmit={placeOrder}>
            <label>
              City
              <input
                value={city}
                onChange={(event) => setCity(event.target.value)}
                maxLength={80}
                required
              />
            </label>

            <label>
              Country code
              <input
                value={countryCode}
                onChange={(event) => setCountryCode(event.target.value)}
                minLength={2}
                maxLength={2}
                required
              />
            </label>

            <label>
              Phone
              <input
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                maxLength={30}
                required
              />
            </label>

            <p>Payment: Cash on delivery</p>

            <button type="submit" disabled={busy}>
              {busy ? 'Placing order...' : 'Place order'}
            </button>
          </form>
        </>
      )}
    </section>
  );
}