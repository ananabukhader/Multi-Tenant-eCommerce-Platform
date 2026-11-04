// OWNER: Noor — see docs/team/04-noor.md
import MerchantApp from './MerchantApp.jsx';

export const routes = [
  { path: '/merchant/*', element: <MerchantApp />, roles: ['merchant'] },
];

export const nav = [
  { to: '/merchant', label: 'My store', roles: ['merchant'] },
];