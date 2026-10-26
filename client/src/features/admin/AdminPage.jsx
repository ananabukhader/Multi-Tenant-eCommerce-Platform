import { useState } from 'react';
import StatsCards from './StatsCards.jsx';
import StoresTable from './StoresTable.jsx';
import AccountsTable from './AccountsTable.jsx';
import './admin.css';

export default function AdminPage() {
  // bumped after every change so the statistics cards reload
  const [version, setVersion] = useState(0);
  const changed = () => setVersion((v) => v + 1);

  return (
    <div className="admin-page">
      <h2>Platform administration</h2>
      <StatsCards version={version} />
      <StoresTable onChanged={changed} />
      <AccountsTable onChanged={changed} />
    </div>
  );
}
