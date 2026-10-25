// OWNER: Yaman — see docs/team/01-yaman.md
import Placeholder from '../../core/Placeholder.jsx';

export const routes = [
  { path: '/admin', element: <Placeholder title="Admin" owner="Yaman" />, roles: ['admin'] },
];

export const nav = [
  { to: '/admin', label: 'Admin', roles: ['admin'] },
];
