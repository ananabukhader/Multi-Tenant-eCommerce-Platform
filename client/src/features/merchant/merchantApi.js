import { api } from '../../core/api.js';

const base = '/api/merchant';

export const getStore = () => api(`${base}/store`);
export const saveStore = (body) => api(`${base}/store`, { method: 'PUT', body });

export const listProducts = (query) => api(`${base}/products`, { query });
export const createProduct = (body) => api(`${base}/products`, { method: 'POST', body });
export const editProduct = (id, body) => api(`${base}/products/${id}`, { method: 'PUT', body });
export const setActive = (id, active) => api(`${base}/products/${id}/active`, { method: 'PATCH', body: { active } });
export const setStock = (id, stockQty) => api(`${base}/products/${id}/stock`, { method: 'PATCH', body: { stockQty } });
export const lowStock = (threshold = 5) => api(`${base}/inventory/low-stock`, { query: { threshold } });

export const listOrders = (query) => api(`${base}/orders`, { query });
export const getOrder = (id) => api(`${base}/orders/${id}`);
export const setOrderStatus = (id, status) => api(`${base}/orders/${id}/status`, { method: 'PATCH', body: { status } });

export const getSales = (query) => api(`${base}/sales`, { query });