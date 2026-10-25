// OWNER: Anan — see docs/team/02-anan.md
import Placeholder from '../../core/Placeholder.jsx';

export const routes = [
  { path: '/', element: <Placeholder title="Catalogue" owner="Anan" /> },
  { path: '/products/:productId', element: <Placeholder title="Product" owner="Anan" /> },
  { path: '/stores/:storeId', element: <Placeholder title="Store" owner="Anan" /> },
];

export const nav = [
  { to: '/', label: 'Shop' },
];
