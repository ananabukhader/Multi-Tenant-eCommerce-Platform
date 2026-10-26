import { api } from '../../core/api.js';

export const getStats = () => api('/api/admin/stats');

export const listStores = (query) => api('/api/admin/stores', { query });
export const setStoreStatus = (storeId, status) => api(`/api/admin/stores/${storeId}`, { method: 'PATCH', body: { status } });

export const listAccounts = (query) => api('/api/admin/accounts', { query });
export const setAccountActive = (accountId, active) => api(`/api/admin/accounts/${accountId}`, { method: 'PATCH', body: { active } });
