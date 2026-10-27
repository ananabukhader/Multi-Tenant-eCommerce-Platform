import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../core/api.js';

export default function CartPage() {
  const [cart, setCart] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadCart() {
      try {
        const { data } = await api('/api/cart');
        if (active) setCart(data);
      } catch (err) {
        if (active) {
          setError(err.message || 'Could not load your cart.');
        }
      }
    }

    loadCart();

    return () => {
      active = false;
    };
  }, []);

  async function updateCart(path, options) {
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      const { data } = await api(path, options);

      setCart(
        data ?? {
          stores: [],
          itemCount: 0,
        },
      );
    } catch (err) {
      setError(err.message || 'Could not update your cart.');
    } finally {
      setBusy(false);
    }
  }

  function changeQuantity(productId, quantity) {
    return updateCart(`/api/cart/items/${productId}`, {
      method: 'PUT',
      body: { quantity },
    });
  }

  function removeItem(productId) {
    return updateCart(`/api/cart/items/${productId}`, {
      method: 'DELETE',
    });
  }

  function clearCart() {
    return updateCart('/api/cart', {
      method: 'DELETE',
    });
  }

  return (
    <section aria-busy={busy}>
      <h1>Your cart</h1>

      {error && <p role="alert">{error}</p>}

      {!cart ? (
        !error && <p role="status">Loading your cart...</p>
      ) : cart.stores.length === 0 ? (
        <>
          <p>Your cart is empty.</p>
          <Link to="/shop">Continue shopping</Link>
        </>
      ) : (
        <>
          <p>Your cart contains {cart.itemCount} items.</p>

          <button
            type="button"
            onClick={clearCart}
            disabled={busy}
          >
            Clear cart
          </button>

          {cart.stores.map((store) => (
            <section
              key={store.storeId}
              style={{
                marginTop: '24px',
                padding: '20px',
                border: '1px solid #ddd',
                borderRadius: '8px',
                background: '#fff',
              }}
            >
              <h2>{store.storeName}</h2>

              <ul style={{ listStyle: 'none', padding: 0 }}>
                {store.items.map((item) => (
                  <li
                    key={item.productId}
                    style={{
                      padding: '16px 0',
                      borderBottom: '1px solid #eee',
                    }}
                  >
                    <h3>{item.title}</h3>

                    <p>
                      Price: {item.price} {store.currency}
                    </p>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.title}`}
                        disabled={busy || item.quantity <= 1}
                        onClick={() =>
                          changeQuantity(
                            item.productId,
                            item.quantity - 1,
                          )
                        }
                      >
                        −
                      </button>

                      <span>Quantity: {item.quantity}</span>

                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.title}`}
                        disabled={busy || item.quantity >= 65535}
                        onClick={() =>
                          changeQuantity(
                            item.productId,
                            item.quantity + 1,
                          )
                        }
                      >
                        +
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Remove ${item.title} from cart`}
                        onClick={() => removeItem(item.productId)}
                      >
                        Remove
                      </button>
                    </div>

                    <p>
                      Line total: {item.lineTotal} {store.currency}
                    </p>
                  </li>
                ))}
              </ul>

              <p>
                <strong>
                  Subtotal: {store.subtotal} {store.currency}
                </strong>
              </p>
              <Link to={`/checkout/${store.storeId}`}>
                Checkout this store
              </Link>
            </section>
          ))}

          {busy && <p role="status">Updating cart...</p>}
        </>
      )}
    </section>
  );
}