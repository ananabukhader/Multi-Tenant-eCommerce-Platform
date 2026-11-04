import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import StorePage from './StorePage.jsx';
import ProductsPage from './ProductsPage.jsx';
import OrdersPage from './OrdersPage.jsx';
import SalesPage from './SalesPage.jsx';
import './merchant.css';

const tabs = [
  { to: 'store', label: 'Store profile' },
  { to: 'products', label: 'Products' },
  { to: 'orders', label: 'Orders' },
  { to: 'sales', label: 'Sales' },
];

export default function MerchantApp() {
  return (
    <div className="m-shell">
      <h1>My store</h1>
      <nav className="m-tabs">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => (isActive ? 'active' : '')}>
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Navigate to="store" replace />} />
        <Route path="store" element={<StorePage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="sales" element={<SalesPage />} />
        <Route path="*" element={<p>Page not found.</p>} />
      </Routes>
    </div>
  );
}