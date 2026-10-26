import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { register } from './authApi.js';
import './auth.css';

const empty = { firstName: '', lastName: '', email: '', phone: '', password: '', confirm: '' };

export default function RegisterPage() {
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault();
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');
    if (form.password !== form.confirm) return setError('Passwords do not match.');
    setBusy(true); setError('');
    try {
      const { confirm, phone, ...body } = form;
      await register(phone ? { ...body, phone } : body);
      await refresh(); // the API signs the new customer in
      navigate('/', { replace: true });
    } catch (err) {
      if (err.code === 'EMAIL_TAKEN') setError('An account with this email already exists.');
      else if (err.code === 'VALIDATION_ERROR') setError('Please check the highlighted fields.');
      else setError(err.message);
    } finally { setBusy(false); }
  }

  return (
    <form className="auth-card" onSubmit={onSubmit}>
      <h2>Create account</h2>
      <div className="row">
        <div><label htmlFor="fn">First name</label><input id="fn" required maxLength={60} value={form.firstName} onChange={set('firstName')} /></div>
        <div><label htmlFor="ln">Last name</label><input id="ln" required maxLength={60} value={form.lastName} onChange={set('lastName')} /></div>
      </div>
      <label htmlFor="em">Email</label>
      <input id="em" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
      <label htmlFor="ph">Phone (optional)</label>
      <input id="ph" type="tel" maxLength={30} value={form.phone} onChange={set('phone')} />
      <label htmlFor="pw">Password</label>
      <input id="pw" type="password" autoComplete="new-password" required minLength={8} value={form.password} onChange={set('password')} />
      <label htmlFor="pw2">Confirm password</label>
      <input id="pw2" type="password" autoComplete="new-password" required value={form.confirm} onChange={set('confirm')} />
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      <p className="auth-alt">Already have an account? <Link to="/login">Sign in</Link></p>
    </form>
  );
}
