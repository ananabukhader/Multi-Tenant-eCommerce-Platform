import { useEffect, useState } from 'react';
import { getSales } from './merchantApi.js';

const PERIODS = [
  { v: 'day', l: 'Day' },
  { v: 'week', l: 'Week (7 days)' },
  { v: 'month', l: 'Month (30 days)' },
  { v: 'year', l: 'Year (12 months)' },
];

// Latest day in the course dataset; the API accepts any YYYY-MM-DD.
const DEFAULT_ANCHOR = '2026-09-12';

function Kpi({ label, value }) {
  return (
    <div className="m-kpi">
      <span className="m-muted">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Bars({ series, unit }) {
  if (!series.length) return <p className="m-muted">No revenue in this period.</p>;
  const W = 640;
  const H = 180;
  const pad = 24;
  const max = Math.max(...series.map((p) => Number(p.revenue)), 1);
  const slot = (W - pad * 2) / series.length;
  const bw = Math.max(2, slot * 0.7);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="m-chart" role="img" aria-label={`Revenue per ${unit}`}>
      <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="#ccc" />
      {series.map((p, i) => {
        const h = (Number(p.revenue) / max) * (H - pad * 2);
        const x = pad + i * slot + (slot - bw) / 2;
        return (
          <rect key={p.date} x={x} y={H - pad - h} width={bw} height={h} fill="#1d4e63">
            <title>{`${p.date}: ${p.revenue} (${p.orders} orders)`}</title>
          </rect>
        );
      })}
      <text x={pad} y={H - 6} fontSize="10" fill="#666">{series[0].date}</text>
      <text x={W - pad} y={H - 6} fontSize="10" fill="#666" textAnchor="end">{series[series.length - 1].date}</text>
      <text x={W - pad} y={12} fontSize="10" fill="#666" textAnchor="end">max {max.toFixed(2)}</text>
    </svg>
  );
}

export default function SalesPage() {
  const [period, setPeriod] = useState('month');
  const [anchor, setAnchor] = useState(DEFAULT_ANCHOR);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return;
    let cancelled = false;
    setLoading(true);
    setErr(null);
    getSales({ period, anchor })
      .then((r) => { if (!cancelled) setData(r.data); })
      .catch((e) => { if (!cancelled) setErr(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [period, anchor]);

  const unit = data?.seriesUnit || 'day';

  return (
    <section>
      <div className="m-toolbar">
        <h2>Sales</h2>
        <div className="m-row">
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map((p) => <option key={p.v} value={p.v}>{p.l}</option>)}
          </select>
          <input type="date" value={anchor} onChange={(e) => setAnchor(e.target.value)} />
        </div>
      </div>
      <p className="m-muted">The period ends on the selected date (included). Revenue counts paid, fulfilled, shipped and delivered orders.</p>

      {err && <p className="m-msg m-error">{err}</p>}
      {loading && <p className="m-muted">Loading… large stores can take a moment the first time.</p>}

      {data && (
        <>
          <div className="m-kpis">
            <Kpi label="Revenue" value={`${data.revenue} ${data.currency}`} />
            <Kpi label="Orders" value={data.orderCount} />
            <Kpi label="Average order" value={`${data.avgOrderValue} ${data.currency}`} />
          </div>

          <h3>Revenue per {unit}</h3>
          <Bars series={data.series} unit={unit} />

          <h3>Top products</h3>
          <table className="m-table">
            <thead><tr><th>Product</th><th>Units</th><th>Revenue</th></tr></thead>
            <tbody>
              {data.topProducts.map((p) => (
                <tr key={p.id}><td>{p.title}</td><td>{p.quantity}</td><td>{p.revenue}</td></tr>
              ))}
              {data.topProducts.length === 0 && <tr><td colSpan="3">No sales in this period.</td></tr>}
            </tbody>
          </table>

          <h3>Orders by status</h3>
          <ul className="m-low">
            {Object.entries(data.byStatus).map(([s, n]) => <li key={s}>{s}: <strong>{n}</strong></li>)}
            {Object.keys(data.byStatus).length === 0 && <li className="m-muted">No orders in this period.</li>}
          </ul>
        </>
      )}
    </section>
  );
}
