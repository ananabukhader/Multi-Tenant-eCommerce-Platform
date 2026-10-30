import CartPage from './CartPage.jsx';
import CartNavLabel from './CartNavLabel.jsx';

export const routes = [
  { path: '/cart', element: <CartPage /> },
];

export const nav = [
  { to: '/cart', label: <CartNavLabel />, roles: ['guest', 'customer'] },
];
