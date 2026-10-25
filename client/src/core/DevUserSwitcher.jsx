// DEV ONLY: impersonate a user via X-Dev-User so you can work before real login exists.
import { useState } from 'react';
import { DEV_USER_KEY } from './api.js';
import { useAuth } from './AuthContext.jsx';

export default function DevUserSwitcher() {
  const { refresh } = useAuth();
  const [value, setValue] = useState(localStorage.getItem(DEV_USER_KEY) || '');
  const apply = (v) => { v ? localStorage.setItem(DEV_USER_KEY, v) : localStorage.removeItem(DEV_USER_KEY); setValue(v); refresh(); };
  return (
    <span className="dev-switcher" title="role:accountId[:tenantId:storeId]">
      dev as&nbsp;
      <input value={value} placeholder="merchant:3:1:1" onChange={(e) => setValue(e.target.value)} onBlur={(e) => apply(e.target.value.trim())} size={14} />
      <button onClick={() => apply('')}>×</button>
    </span>
  );
}
