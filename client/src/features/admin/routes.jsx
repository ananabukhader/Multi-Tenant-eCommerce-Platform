import AdminPage from './AdminPage.jsx';

export const routes = [
  { path: '/admin', element: <AdminPage />, roles: ['admin'] },
];

export const nav = [
  { to: '/admin', label: 'Admin', roles: ['admin'] },
];
