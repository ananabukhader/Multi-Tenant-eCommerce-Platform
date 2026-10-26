import { api } from '../../core/api.js';

export const login = (email, password) => api('/api/auth/login', { method: 'POST', body: { email, password } });
export const register = (body) => api('/api/auth/register', { method: 'POST', body });
export const logout = () => api('/api/auth/logout', { method: 'POST' });
export const myStores = () => api('/api/auth/my-stores');
export const setActiveStore = (storeId) => api('/api/auth/active-store', { method: 'POST', body: { storeId } });

/** Where each role lands after signing in. */
export const homeFor = (role) => ({ merchant: '/merchant', admin: '/admin' }[role] || '/');
