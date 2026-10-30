import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Lock, Minus, Package, Plus, ShoppingBag,
  Store, Trash2,
} from 'lucide-react';
import { api } from '../../core/api.js';
import { useAuth } from '../../core/AuthContext.jsx';
import './cart.css';

export default function CartPage() {
  const { user, loading } = useAuth();
  const [cart, setCart] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mutationInProgress = useRef(false);
  const requestNumber = useRef(0);

  useEffect(() => {
    if (loading) return undefined;

    let active = true;
    setCart(null);
    setError('');

    async function loadCart() {
      const request = ++requestNumber.current;

      try {
        const { data } = await api('/api/cart');

        if (active && request === requestNumber.current) {
          setCart(data);
        }
      } catch (err) {
        if (active && request === requestNumber.current) {
          setError(err.message || 'Could not load your cart.');
        }
      }
    }

    loadCart();

    return () => {
      active = false;
      requestNumber.current += 1;
    };
  }, [user?.id, user?.role, loading]);

  async function updateCart(path, options) {
    if (mutationInProgress.current) return;

    mutationInProgress.current = true;
    const request = ++requestNumber.current;
    setBusy(true);
    setError('');

    try {
      const { data } = await api(path, options);
      window.dispatchEvent(new Event('souqly:cart-changed'));

      if (request === requestNumber.current) {
        setCart(data ?? { stores: [], itemCount: 0 });
      }
    } catch (err) {
      if (request === requestNumber.current) {
        setError(err.message || 'Could not update your cart.');
      }
    } finally {
      mutationInProgress.current = false;
      setBusy(false);
    }
  }

  const changeQuantity = (productId, quantity) =>
    updateCart(`/api/cart/items/${productId}`, {
      method: 'PUT',
      body: { quantity },
    });

  const removeItem = (productId) =>
    updateCart(`/api/cart/items/${productId}`, {
      method: 'DELETE',
    });

  const clearCart = () =>
    updateCart('/api/cart', { method: 'DELETE' });

  return (
    <section className="sq-cart" aria-busy={busy || (!cart && !error)}>
      <div className="sq-cart-toolbar">
        <div>
          <h1 className="sq-cart-title">Cart</h1>
          {cart && cart.itemCount > 0 && (
            <p className="sq-cart-subtitle">
              {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'}
              {' from '}
              {cart.stores.length}
              {' '}
              {cart.stores.length === 1 ? 'store' : 'stores'}
            </p>
          )}
        </div>

        {cart && cart.itemCount > 0 && (
          <button
            type="button"
            className="sq-cart-remove"
            onClick={clearCart}
            disabled={busy}
          >
            <Trash2 size={15} aria-hidden="true" />
            Clear cart
          </button>
        )}
      </div>

      {error && (
        <div className="sq-cart-alert" role="alert">
          {error}
        </div>
      )}

      {!cart && !error && (
        <p className="sq-cart-status" role="status">
          Loading your cart...
        </p>
      )}

      {cart && cart.stores.length === 0 && (
        <div className="sq-cart-empty">
          <div className="sq-cart-empty-icon">
            <ShoppingBag size={32} aria-hidden="true" />
          </div>
          <h2>Your cart is empty</h2>
          <p>
            Discover independent stores and add something you love.
          </p>
          <Link className="sq-cart-checkout" to="/stores">
            Browse stores
          </Link>
        </div>
      )}

      {cart && cart.stores.length > 0 && (
        <div className="sq-cart-grid">
          <div>
            <div className="sq-cart-stores">
              {cart.stores.map((store) => (
                <section className="sq-cart-card" key={store.storeId}>
                  <header className="sq-cart-store-header">
                    <span className="sq-cart-store-icon">
                      <Store size={18} aria-hidden="true" />
                    </span>
                    <h2>{store.storeName}</h2>
                  </header>

                  <ul className="sq-cart-items">
                    {store.items.map((item) => (
                      <li className="sq-cart-item" key={item.productId}>
                        <div
                          className="sq-cart-product-art"
                          aria-hidden="true"
                        >
                          <Package />
                        </div>

                        <div className="sq-cart-item-body">
                          <div className="sq-cart-item-top">
                            <div>
                              <Link
                                className="sq-cart-product-name"
                                to={`/products/${item.productId}`}
                              >
                                {item.title}
                              </Link>
                              <p className="sq-cart-price">
                                {item.price} {store.currency} each
                              </p>
                            </div>
                            <p className="sq-cart-line-total">
                              {item.lineTotal} {store.currency}
                            </p>
                          </div>

                          <div className="sq-cart-item-actions">
                            <div
                              className="sq-cart-quantity"
                              role="group"
                              aria-label={`Quantity of ${item.title}`}
                            >
                              <button
                                type="button"
                                disabled={busy || item.quantity <= 1}
                                aria-label={`Decrease quantity of ${item.title}`}
                                onClick={() =>
                                  changeQuantity(
                                    item.productId,
                                    item.quantity - 1,
                                  )
                                }
                              >
                                <Minus size={14} aria-hidden="true" />
                              </button>
                              <span aria-live="polite">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={busy || item.quantity >= 65535}
                                aria-label={`Increase quantity of ${item.title}`}
                                onClick={() =>
                                  changeQuantity(
                                    item.productId,
                                    item.quantity + 1,
                                  )
                                }
                              >
                                <Plus size={14} aria-hidden="true" />
                              </button>
                            </div>

                            <button
                              type="button"
                              className="sq-cart-remove"
                              disabled={busy}
                              aria-label={`Remove ${item.title} from cart`}
                              onClick={() => removeItem(item.productId)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              Remove
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <Link className="sq-cart-continue" to="/stores">
              <ArrowLeft size={16} aria-hidden="true" />
              Continue shopping
            </Link>

            {busy && (
              <p className="sq-cart-status" role="status">
                Updating cart...
              </p>
            )}
          </div>

          <aside className="sq-cart-summary">
            <h2>Order summary</h2>

            {cart.stores.map((store) => (
              <div
                className="sq-cart-summary-store"
                key={store.storeId}
              >
                <p className="sq-cart-summary-name">
                  {store.storeName}
                </p>
                <div className="sq-cart-row">
                  <span>Subtotal</span>
                  <strong>
                    {store.subtotal} {store.currency}
                  </strong>
                </div>
                <div className="sq-cart-row">
                  <span>Shipping</span>
                  <span>Free</span>
                </div>

                {busy ? (
                  <p className="sq-cart-note">
                    Updating your cart…
                  </p>
                ) : (
                  <Link
                    className="sq-cart-checkout"
                    to={`/checkout/${store.storeId}`}
                  >
                    <Lock size={15} aria-hidden="true" />
                    Checkout this store
                  </Link>
                )}
              </div>
            ))}

            <p className="sq-cart-note">
              Each store has its own checkout and currency.
              Payment is cash on delivery.
            </p>
          </aside>
        </div>
      )}
    </section>
  );
}
