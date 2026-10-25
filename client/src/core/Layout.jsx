import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import DevUserSwitcher from './DevUserSwitcher.jsx';

export default function Layout({ navItems }) {
  const { user } = useAuth();
  const role = user?.role || 'guest';
  const visible = navItems.filter((n) => !n.roles || n.roles.includes(role));
  return (
    <>
      <header className="topbar">
        <NavLink to="/" className="brand">Souq<span>ly</span></NavLink>
        <nav>{visible.map((n) => <NavLink key={n.to} to={n.to}>{n.label}</NavLink>)}</nav>
        <span className="who">{user ? `${user.name} (${user.role})` : 'guest'}</span>
        {import.meta.env.DEV && <DevUserSwitcher />}
      </header>
      <main className="container"><Outlet /></main>
    </>
  );
}
