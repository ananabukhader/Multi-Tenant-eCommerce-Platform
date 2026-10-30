import { ApiError, DEV_USER_KEY } from '../../core/api.js';

export async function submitOrder(body, requestKey) {
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'Idempotency-Key': requestKey,
  };

  const devUser =
    import.meta.env.DEV && localStorage.getItem(DEV_USER_KEY);

  if (devUser) {
    headers['X-Dev-User'] = devUser;
  }

  const response = await fetch('/api/orders', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(body),
  });

  const json = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = json.error || {};

    throw new ApiError(
      response.status,
      error.code || 'HTTP_ERROR',
      error.message || response.statusText,
      error.details,
    );
  }

  window.dispatchEvent(new Event('souqly:cart-changed'));
  return json;
}