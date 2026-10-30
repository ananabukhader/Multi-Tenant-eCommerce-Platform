import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../core/api.js';
import { submitOrder } from './ordersApi.js';
import {
  ArrowLeft, Banknote, CheckCircle2, Lock, Package,
} from 'lucide-react';
import './orders.css';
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
  (
    err.status === 400 ||
    err.code === 'INSUFFICIENT_STOCK' ||
    (
      err.status === 404 &&
      err.code === 'NOT_FOUND' &&
      err.message === 'Store not found'
    )
  )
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
  (
    err.status === 400 ||
    err.code === 'INSUFFICIENT_STOCK' ||
    (
      err.status === 404 &&
      err.code === 'NOT_FOUND' &&
      err.message === 'Store not found'
    )
  )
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
      <section className="sq-orders">
        <div className="sq-orders-card sq-orders-success">
          <div className="sq-orders-success-icon">
            <CheckCircle2 size={36} aria-hidden="true" />
          </div>
          <h1 className="sq-orders-title">Order details</h1>
          <p className="sq-orders-subtitle">
            Your order details are shown below.
          </p>
          <p className="sq-orders-number">{order.orderNumber}</p>
          <p className="sq-orders-subtitle">Status: {order.status}</p>

          {(cartCleanup === 'changed' || cartCleanup === 'unavailable') && (
            <div className="sq-orders-alert" role="alert">
              Please review your cart. Some items may still be in it.
            </div>
          )}

          <div className="sq-orders-row sq-orders-total">
            <span>Total</span>
            <strong>{order.total} {order.currency}</strong>
          </div>
          <Link
            className="sq-orders-primary"
            to={`/orders/${order.id}`}
          >
            View order details
          </Link>
          <Link className="sq-orders-text-link" to="/orders">
            View my orders
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="sq-orders" aria-busy={busy}>
      <Link className="sq-orders-back" to="/cart">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to cart
      </Link>

      <h1 className="sq-orders-title">Checkout</h1>
      <p className="sq-orders-subtitle">
        Enter your delivery details and review your order.
      </p>

      {error && (
        <div className="sq-orders-alert" role="alert">
          {error}
        </div>
      )}

      {checkingSaved && (
        <p className="sq-orders-status" role="status">
          Checking saved checkout...
        </p>
      )}

      {!checkingSaved && savedAttempt && (
        <div className="sq-orders-recovery">
          <strong>A previous checkout needs confirmation</strong>
          <p>
            Retrying may place the order if it was not created yet.
          </p>
          <button
            className="sq-orders-primary"
            type="button"
            onClick={retrySavedCheckout}
            disabled={busy}
          >
            {busy ? 'Checking...' : 'Retry saved checkout'}
          </button>
          <Link className="sq-orders-text-link" to="/orders">
            Check my orders
          </Link>
        </div>
      )}

      {loading && (
        <p className="sq-orders-status" role="status">
          Loading your cart...
        </p>
      )}

      {!loading && !store && !savedAttempt && !checkingSaved && (
        <div className="sq-orders-card" style={{ marginTop: 24 }}>
          <h2>No items were found for this store</h2>
          <Link className="sq-orders-text-link" to="/cart">
            Return to cart
          </Link>
        </div>
      )}

      {!loading && !checkingSaved && !savedAttempt && store && (
        <form className="sq-checkout-grid" onSubmit={placeOrder}>
          <div className="sq-orders-stack">
            <section className="sq-orders-card">
              <h2>
                <span className="sq-orders-step">1</span>
                Delivery details
              </h2>

              <div className="sq-orders-fields">
                <label className="sq-orders-field" htmlFor="shipping-city">
                  City
                  <input
                    id="shipping-city"
                    name="city"
                    autoComplete="address-level2"
                    placeholder="Enter your city"
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    maxLength={80}
                    disabled={busy}
                    required
                  />
                </label>

                <label className="sq-orders-field" htmlFor="shipping-country">
                  Country code
                  <input
                    id="shipping-country"
                    name="countryCode"
                    autoComplete="country"
                    placeholder="PS"
                    value={countryCode}
                    onChange={(event) => setCountryCode(event.target.value)}
                    minLength={2}
                    maxLength={2}
                    pattern="[A-Za-z]{2}"
                    title="Enter a two-letter country code, such as PS"
                    disabled={busy}
                    required
                  />
                </label>

                <label
                  className="sq-orders-field sq-orders-field-full"
                  htmlFor="shipping-phone"
                >
                  Phone number
                  <input
                    id="shipping-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="Enter your phone number"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    maxLength={30}
                    disabled={busy}
                    required
                  />
                </label>
              </div>
            </section>

            <section className="sq-orders-card">
              <h2>
                <span className="sq-orders-step">2</span>
                Payment method
              </h2>
              <div className="sq-orders-payment">
                <Banknote size={24} aria-hidden="true" />
                <div>
                  <strong>Cash on delivery</strong>
                  <p>Pay when your order arrives.</p>
                </div>
              </div>
            </section>
          </div>

          <aside className="sq-orders-card sq-orders-summary">
            <h2>Order summary</h2>
            <p className="sq-orders-store">{store.storeName}</p>

            <ul className="sq-orders-lines">
              {store.items.map((item) => (
                <li className="sq-orders-line" key={item.productId}>
                  <span className="sq-orders-line-art">
                    <Package size={22} aria-hidden="true" />
                  </span>
                  <div className="sq-orders-line-name">
                    {item.title}
                    <small>
                      {item.quantity} × {item.price} {store.currency}
                    </small>
                  </div>
                  <span className="sq-orders-line-price">
                    {item.lineTotal} {store.currency}
                  </span>
                </li>
              ))}
            </ul>

            <div className="sq-orders-row">
              <span>Subtotal</span>
              <strong>{store.subtotal} {store.currency}</strong>
            </div>
            <div className="sq-orders-row">
              <span>Shipping</span>
              <span>Free</span>
            </div>
            <div className="sq-orders-row sq-orders-total">
              <span>Total</span>
              <strong>{store.subtotal} {store.currency}</strong>
            </div>

            <button
              className="sq-orders-primary"
              type="submit"
              disabled={busy}
            >
              <Lock size={16} aria-hidden="true" />
              {busy ? 'Placing order...' : 'Place order'}
            </button>

            <p className="sq-orders-note">
              This order contains items from {store.storeName}.
              Payment is cash on delivery.
            </p>
          </aside>
        </form>
      )}
    </section>
  );
}
