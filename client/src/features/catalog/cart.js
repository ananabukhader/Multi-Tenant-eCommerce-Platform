// Add to cart through the cart API. PUT takes the absolute quantity, so read the current one first.
import { api } from '../../core/api.js';

export async function addToCart(productId, quantity = 1) {
  const { data: cart } = await api('/api/cart');
  const current = (cart?.stores ?? [])
    .flatMap((s) => s.items)
    .find((i) => Number(i.productId) === Number(productId))?.quantity ?? 0;
  const { data } = await api(`/api/cart/items/${productId}`, { method: 'PUT', body: { quantity: current + quantity } });
  window.dispatchEvent(new Event('souqly:cart-changed'));
  return data;
}
