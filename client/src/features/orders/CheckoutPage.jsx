import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../core/api.js';
import { submitOrder } from './ordersApi.js';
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
  const [savedAttempt, setSavedAttempt] = useState(null);
    const [checkingSaved, setCheckingSaved] = useState(true);
      const [cartCleanup, setCartCleanup] = useState(null);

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

  useEffect(() => {
    let active = true;

    async function loadSavedAttempt() {
      try {
        const storageKey = await getCheckoutStorageKey();
        const saved = sessionStorage.getItem(storageKey);

        if (active) {
          setSavedAttempt(saved ? JSON.parse(saved) : null);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Could not check the saved checkout.');
        }
      } finally {
        if (active) {
          setCheckingSaved(false);
        }
      }
    }

    loadSavedAttempt();

    return () => {
      active = false;
    };
  }, [storeId]);

async function getCheckoutStorageKey() {
  const { data } = await api('/api/session');

  if (!data.user || data.user.role !== 'customer') {
    throw new Error('Please sign in as a customer.');
  }

  return `souqly.checkout.${data.user.id}.${storeId}`;
}
 async function placeOrder(event) {
   event.preventDefault();
   if (busy) return;

   setBusy(true);
   setError('');


   const body = {
     storeId: Number(storeId),
     shipping: {
       city: city.trim(),
       countryCode: countryCode.trim().toUpperCase(),
       phone: phone.trim(),
     },
   };
  let storageKey;
   try {
    storageKey = await getCheckoutStorageKey();
         const saved = sessionStorage.getItem(storageKey);
     let attempt = saved ? JSON.parse(saved) : null;

     if (attempt && JSON.stringify(attempt.body) !== JSON.stringify(body)) {
       setError(
         'A previous checkout is unresolved. Check My orders before starting a different checkout.',
       );
       return;
     }

     if (!attempt) {
       attempt = {
         key: crypto.randomUUID(),
         body,
       };

       sessionStorage.setItem(storageKey, JSON.stringify(attempt));
             setSavedAttempt(attempt);
     }

     const { data, meta } = await submitOrder(attempt.body, attempt.key);

     sessionStorage.removeItem(storageKey);
     setSavedAttempt(null);
     setCartCleanup(meta?.cartCleanup ?? null);
     setOrder(data);

   } catch (err) {
if (
  storageKey &&
  (err.status === 400 || err.code === 'INSUFFICIENT_STOCK')
) {           sessionStorage.removeItem(storageKey);
           setSavedAttempt(null);
         }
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
async function retrySavedCheckout() {
  if (busy) return;

  setBusy(true);
  setError('');
  let storageKey;
  try {
    storageKey = await getCheckoutStorageKey();
        const saved = sessionStorage.getItem(storageKey);

    if (!saved) {
      setSavedAttempt(null);
      setError('No saved checkout was found for this account.');
      return;
    }

    const attempt = JSON.parse(saved);

const { data, meta } = await submitOrder(
    attempt.body,
      attempt.key,
    );
    sessionStorage.removeItem(storageKey);
    setSavedAttempt(null);
    setCartCleanup(meta?.cartCleanup ?? null);
    setOrder(data);
  } catch (err) {
if (
  storageKey &&
  (err.status === 400 || err.code === 'INSUFFICIENT_STOCK')
) {            sessionStorage.removeItem(storageKey);
            setSavedAttempt(null);
          }
    if (!err.status || err.status >= 500) {
      setError(
        'We could not confirm the result. Check My orders before trying again.',
      );
    } else {
      setError(err.message || 'Could not retry the saved checkout.');
    }
  } finally {
    setBusy(false);
  }
}
  if (order) {
    return (
      <section>
            <h1>Order details</h1>
            <p>Order number: {order.orderNumber}</p>
            <p>Status: {order.status}</p>
            {(cartCleanup === 'changed' || cartCleanup === 'unavailable') && (
              <p role="alert">
                Please review your cart. Some items may still be in it.
              </p>
            )}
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
            {checkingSaved && <p role="status">Checking saved checkout...</p>}

            {!checkingSaved && savedAttempt && (
              <div>
                <p>
                  A previous checkout needs confirmation. Retrying may place
                  the order if it was not created yet.
                </p>

                <button
                  type="button"
                  onClick={retrySavedCheckout}
                  disabled={busy}
                >
                  {busy ? 'Checking...' : 'Retry saved checkout'}
                </button>

                <p><Link to="/orders">Check my orders</Link></p>
              </div>
            )}
      {loading && <p role="status">Loading your cart...</p>}

      {!loading && !store && (
        <>
          <p>No items were found for this store.</p>
          <Link to="/cart">Return to cart</Link>
        </>
      )}

      {!loading && !checkingSaved && !savedAttempt && store && (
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