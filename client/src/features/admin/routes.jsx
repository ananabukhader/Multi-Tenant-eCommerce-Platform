import Placeholder from '../../core/Placeholder.jsx';

export const routes = [
  { path: '/admin', element: <Placeholder title="Admin" />, roles: ['admin'] },
];

export const nav = [
  { to: '/admin', label: 'Admin', roles: ['admin'] },
];
