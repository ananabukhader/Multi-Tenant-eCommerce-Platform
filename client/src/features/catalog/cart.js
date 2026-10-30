// Add to cart through the cart API. The increment endpoint adds `quantity` pieces on the server in one
// step, so two quick clicks (or two tabs) cannot overwrite each other.
// No automatic retry: if the connection drops, the add may already have happened, so a retry could add twice.
import { api } from '../../core/api.js';

export async function addToCart(productId, quantity = 1) {
  const { data } = await api(`/api/cart/items/${productId}/increment`, { method: 'POST', body: { quantity } });
  window.dispatchEvent(new Event('souqly:cart-changed'));
  return data;
}
