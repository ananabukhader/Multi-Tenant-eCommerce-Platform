import LoginPage from './LoginPage.jsx';
import RegisterPage from './RegisterPage.jsx';
import LogoutPage from './LogoutPage.jsx';
import StoreSwitcherPage from './StoreSwitcherPage.jsx';

export const routes = [
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/logout', element: <LogoutPage /> },
  { path: '/account/store', element: <StoreSwitcherPage />, roles: ['merchant'] },
];

export const nav = [
  { to: '/login', label: 'Sign in', roles: ['guest'] },
  { to: '/register', label: 'Register', roles: ['guest'] },
  { to: '/account/store', label: 'Switch store', roles: ['merchant'] },
  { to: '/logout', label: 'Sign out', roles: ['customer', 'merchant', 'admin'] },
];
