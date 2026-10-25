// Shared. Features are auto-loaded from src/features/<name>/routes.jsx — never edit this file to add a page.
// Each feature exports: routes = [{ path, element, roles? }], nav = [{ to, label, roles? }]
import { Routes, Route } from 'react-router-dom';
import Layout from './core/Layout.jsx';
import RequireRole from './core/RequireRole.jsx';

const features = import.meta.glob('./features/*/routes.jsx', { eager: true });
const routes = Object.values(features).flatMap((m) => m.routes || []);
export const navItems = Object.values(features).flatMap((m) => m.nav || []);

export default function App() {
  return (
    <Routes>
      <Route element={<Layout navItems={navItems} />}>
        {routes.map((r) => (
          <Route
            key={r.path}
            path={r.path}
            element={r.roles ? <RequireRole roles={r.roles}>{r.element}</RequireRole> : r.element}
          />
        ))}
        <Route path="*" element={<p>Page not found.</p>} />
      </Route>
    </Routes>
  );
}
