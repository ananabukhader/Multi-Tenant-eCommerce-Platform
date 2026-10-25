// OWNER: Amal
import CartPage from './CartPage.jsx';

export const routes = [
  { path: '/cart', element: <CartPage /> },
];

export const nav = [
  { to: '/cart', label: 'Cart', roles: ['guest', 'customer'] },
];