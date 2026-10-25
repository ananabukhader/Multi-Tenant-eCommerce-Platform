// Shared fetch wrapper. Usage: const { data, meta } = await api('/api/catalog/products', { query: { limit: 20 } });
// Throws ApiError { status, code, message, details } on non-2xx.
export class ApiError extends Error {
  constructor(status, code, message, details) { super(message); Object.assign(this, { status, code, details }); }
}

export const DEV_USER_KEY = 'souqly.devUser';

export async function api(path, { method = 'GET', body, query } = {}) {
  const url = new URL(path, window.location.origin);
  Object.entries(query || {}).forEach(([k, v]) => v !== undefined && v !== '' && v !== null && url.searchParams.set(k, v));
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const dev = import.meta.env.DEV && localStorage.getItem(DEV_USER_KEY);
  if (dev) headers['X-Dev-User'] = dev;

  const res = await fetch(url, { method, headers, credentials: 'include', body: body !== undefined ? JSON.stringify(body) : undefined });
  if (res.status === 204) return { data: null };
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = json.error || {};
    throw new ApiError(res.status, e.code || 'HTTP_ERROR', e.message || res.statusText, e.details);
  }
  return json;
}
