import CheckoutPage from './CheckoutPage.jsx';
import OrdersPage from './OrdersPage.jsx';
import OrderDetailsPage from './OrderDetailsPage.jsx';

export const routes = [
  {
    path: '/orders',
    element: <OrdersPage />,
    roles: ['customer'],
  },
  {
    path: '/orders/:orderId',
    element: <OrderDetailsPage />,
    roles: ['customer'],
  },
  {
    path: '/checkout/:storeId',
    element: <CheckoutPage />,
    roles: ['customer'],
  },
];

export const nav = [
  { to: '/orders', label: 'My orders', roles: ['customer'] },
];