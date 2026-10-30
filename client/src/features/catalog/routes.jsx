import Shell from './ui/Shell.jsx';
import HomePage from './pages/HomePage.jsx';
import StoresPage from './pages/StoresPage.jsx';
import StorefrontPage from './pages/StorefrontPage.jsx';
import ProductListingPage from './pages/ProductListingPage.jsx';
import ProductDetailsPage from './pages/ProductDetailsPage.jsx';

const page = (element) => <Shell>{element}</Shell>;

export const routes = [
  { path: '/', element: page(<HomePage />) },
  { path: '/products', element: page(<ProductListingPage />) },
  { path: '/products/:productId', element: page(<ProductDetailsPage />) },
  { path: '/stores', element: page(<StoresPage />) },
  { path: '/stores/:slug', element: page(<StorefrontPage />) },
  { path: '/stores/:slug/products', element: page(<ProductListingPage />) },
];

export const nav = [
  { to: '/', label: 'Shop' },
  { to: '/stores', label: 'Stores' },
];
