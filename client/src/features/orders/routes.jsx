import Placeholder from '../../core/Placeholder.jsx';

export const routes = [
  { path: '/orders', element: <Placeholder title="My orders" />, roles: ['customer'] },
  { path: '/checkout/:storeId', element: <Placeholder title="Checkout" />, roles: ['customer'] },
];

export const nav = [
  { to: '/orders', label: 'My orders', roles: ['customer'] },
];
