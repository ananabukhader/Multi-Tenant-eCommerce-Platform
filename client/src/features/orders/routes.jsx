import CheckoutPage from './CheckoutPage.jsx';
import OrdersPage from './OrdersPage.jsx';
import OrderDetailsPage from './OrderDetailsPage.jsx';

import { useParams } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';

function OrderPageScope({ page: Page }) {
  const { user, loading } = useAuth();
  const { orderId, storeId } = useParams();

  if (loading) return <p role="status">Loading...</p>;
  if (!user || user.role !== 'customer') return null;

  const pageKey = JSON.stringify([
    user.id,
    user.role,
    orderId ?? null,
    storeId ?? null,
  ]);

  return <Page key={pageKey} />;
}

export const routes = [
  {
    path: '/orders',
    element: <OrderPageScope page={OrdersPage} />,
    roles: ['customer'],
  },
  {
    path: '/orders/:orderId',
    element: <OrderPageScope page={OrderDetailsPage} />,
    roles: ['customer'],
  },
  {
    path: '/checkout/:storeId',
    element: <OrderPageScope page={CheckoutPage} />,
    roles: ['customer'],
  },
];

export const nav = [
  { to: '/orders', label: 'My orders', roles: ['customer'] },
];