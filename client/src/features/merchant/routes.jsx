// OWNER: Noor — see docs/team/04-noor.md
import Placeholder from '../../core/Placeholder.jsx';

export const routes = [
  { path: '/merchant/*', element: <Placeholder title="Merchant dashboard" owner="Noor" />, roles: ['merchant'] },
];

export const nav = [
  { to: '/merchant', label: 'My store', roles: ['merchant'] },
];
