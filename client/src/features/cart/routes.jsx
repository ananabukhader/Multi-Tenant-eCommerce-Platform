// OWNER: Amal — see docs/team/03-amal.md
import Placeholder from '../../core/Placeholder.jsx';

export const routes = [
  { path: '/cart', element: <Placeholder title="Cart" owner="Amal" /> },
];

export const nav = [
  { to: '/cart', label: 'Cart', roles: ['guest', 'customer'] },
];
