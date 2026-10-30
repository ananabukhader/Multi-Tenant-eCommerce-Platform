import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../../core/api.js';
import { useAuth } from '../../core/AuthContext.jsx';

export default function CartNavLabel() {
  const [count, setCount] = useState(null);
  const { user, loading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (loading) return undefined;

    let active = true;
    let requestNumber = 0;

    async function refreshCount() {
      const currentRequest = ++requestNumber;

      try {
        const { data } = await api('/api/cart');
        if (active && currentRequest === requestNumber) {
          setCount(data.itemCount);
        }
      } catch {
        if (active && currentRequest === requestNumber) {
          setCount(null);
        }
      }
    }

    refreshCount();
    window.addEventListener('souqly:cart-changed', refreshCount);
    window.addEventListener('focus', refreshCount);

    return () => {
      active = false;
      window.removeEventListener('souqly:cart-changed', refreshCount);
      window.removeEventListener('focus', refreshCount);
    };
  }, [user?.id, user?.role, loading, location.pathname]);

  return count === null ? 'Cart' : `Cart (${count})`;
}
