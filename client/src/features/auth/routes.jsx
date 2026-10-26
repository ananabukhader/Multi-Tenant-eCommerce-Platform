// OWNER: Yaman — see docs/team/01-yaman.md
import LoginPage from './LoginPage.jsx';
import RegisterPage from './RegisterPage.jsx';
import LogoutPage from './LogoutPage.jsx';

export const routes = [
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/logout', element: <LogoutPage /> },
];

export const nav = [
  { to: '/login', label: 'Sign in', roles: ['guest'] },
  { to: '/register', label: 'Register', roles: ['guest'] },
  { to: '/logout', label: 'Sign out', roles: ['customer', 'merchant', 'admin'] },
];
