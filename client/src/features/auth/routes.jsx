// OWNER: Yaman — see docs/team/01-yaman.md
import Placeholder from '../../core/Placeholder.jsx';

export const routes = [
  { path: '/login', element: <Placeholder title="Sign in" owner="Yaman" /> },
  { path: '/register', element: <Placeholder title="Register" owner="Yaman" /> },
];

export const nav = [
  { to: '/login', label: 'Sign in', roles: ['guest'] },
];
