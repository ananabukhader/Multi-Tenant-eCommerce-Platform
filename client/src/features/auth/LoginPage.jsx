import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { login, homeFor } from './authApi.js';
import './auth.css';

const MESSAGES = {
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  ACCOUNT_LOCKED: 'Too many failed attempts. Please try again in 15 minutes.',
  ACCOUNT_DISABLED: 'This account is disabled. Contact the platform admin.',
};

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { refresh } = useAuth();
  const navigate = useNavigate();

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { data } = await login(email, password);
      await refresh();
      navigate(homeFor(data.user.role), { replace: true });
    } catch (err) {
      setError(MESSAGES[err.code] || err.message);
    } finally { setBusy(false); }
  }

  return (
    <form className="auth-card" onSubmit={onSubmit}>
      <h2>Sign in</h2>
      <label htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="password">Password</label>
      <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      <p className="auth-alt">New to Souqly? <Link to="/register">Create an account</Link></p>
    </form>
  );
}
