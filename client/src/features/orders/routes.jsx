// OWNER: Amal — see docs/team/03-amal.md
import Placeholder from '../../core/Placeholder.jsx';

export const routes = [
  { path: '/orders', element: <Placeholder title="My orders" owner="Amal" />, roles: ['customer'] },
  { path: '/checkout/:storeId', element: <Placeholder title="Checkout" owner="Amal" />, roles: ['customer'] },
];

export const nav = [
  { to: '/orders', label: 'My orders', roles: ['customer'] },
];
