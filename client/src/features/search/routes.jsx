import Shell from '../catalog/ui/Shell.jsx';
import SearchPage from './SearchPage.jsx';

export const routes = [
  { path: '/search', element: <Shell><SearchPage /></Shell> },
];

export const nav = [
  { to: '/search', label: 'Search' },
];
