import { useEffect, useState } from 'react';
import { getStats } from './adminApi.js';

const Card = ({ title, value, children }) => (
  <div className="admin-card">
    <div className="admin-card-title">{title}</div>
    <div className="admin-card-value">{value}</div>
    <div className="admin-card-detail">{children}</div>
  </div>
);

/** `version` changes whenever stores or accounts are modified, so the numbers stay current. */
export default function StatsCards({ version }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    getStats()
      .then(({ data }) => { if (current) { setStats(data); setError(''); } })
      .catch((err) => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [version]);

  if (error) return <div className="admin-error" role="alert">Could not load statistics: {error}</div>;
  if (!stats) return <p className="admin-muted">Loading statistics…</p>;

  const { stores, tenantsByPlan, accounts, ordersToday } = stats;
  return (
    <div className="admin-cards">
      <Card title="Stores" value={stores.active + stores.suspended}>
        {stores.active} active · {stores.suspended} suspended
      </Card>
      <Card title="Tenants" value={tenantsByPlan.basic + tenantsByPlan.pro + tenantsByPlan.enterprise}>
        {tenantsByPlan.basic} basic · {tenantsByPlan.pro} pro · {tenantsByPlan.enterprise} enterprise
      </Card>
      <Card title="Accounts" value={accounts.customers + accounts.merchants + accounts.admins}>
        {accounts.customers} customers · {accounts.merchants} merchants · {accounts.admins} admins
      </Card>
      <Card title="Orders today" value={ordersToday}>since midnight</Card>
    </div>
  );
}
