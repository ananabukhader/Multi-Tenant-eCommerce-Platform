import { useAuth } from './AuthContext.jsx';

export default function RequireRole({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <p>Loading…</p>;
  if (!user) return <p>Please sign in.</p>;
  if (!roles.includes(user.role)) return <p>You don't have access to this page.</p>;
  return children;
}
