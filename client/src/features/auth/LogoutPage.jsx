import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { logout } from './authApi.js';

export default function LogoutPage() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    logout().catch(() => {}).finally(async () => { await refresh(); navigate('/', { replace: true }); });
  }, [refresh, navigate]);
  return <p>Signing out…</p>;
}
