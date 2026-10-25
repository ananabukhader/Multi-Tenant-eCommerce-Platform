# Souqly — Multi-Tenant eCommerce Platform (Frontend)

A marketplace where many independent stores (tenants) sell on one platform.
Shoppers browse every store and check out once; each merchant manages only their own store.

Frontend only. Mock data + a service layer ready to be connected to a NestJS API.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build -> dist/
npm run preview    # serve the production build
```

## Demo merchant accounts (password: `demo1234`)

| Store         | Email                    |
|---------------|--------------------------|
| TechZone      | hello@techzone.store     |
| Maison Linen  | studio@maisonlinen.co    |
| Atlas Outdoor | crew@atlasoutdoor.com    |

Each account opens a different store. Registering a new merchant creates a new, empty store.

## Routes

Shopper: `/`, `/stores`, `/store/:storeId`, `/store/:storeId/products`, `/store/:storeId/product/:productId`,
`/search`, `/cart`, `/checkout`, `/order-success/:orderId`, `/orders`

Merchant: `/merchant/login`, `/merchant/register`, `/merchant/dashboard`, `/merchant/orders`,
`/merchant/orders/:orderId`, `/merchant/products`, `/merchant/products/new`,
`/merchant/products/:productId/edit`, `/merchant/analytics`, `/merchant/settings`

`:storeId` accepts either the id (`store-001`) or the slug (`techzone`).

## Structure

```
src/
  types/            Shared TypeScript types (Store, Product, Order, ...)
  data/             Mock data: stores, products, orders, customers, analytics
  services/
    api.ts          Service layer — the only thing pages import for data
    http.ts         fetch wrapper for the real backend (VITE_API_URL)
    mockDb.ts       In-memory DB persisted to localStorage
    session.ts      Merchant session (stands in for a JWT)
  context/          Cart, Toast, Auth providers
  hooks/            useAsync, useDebounce, useRecentlyViewed, useDocumentTitle
  lib/              Formatting helpers, icon map, categories, events
  components/
    ui/             Button, Input, Select, Badge, Modal, ConfirmDialog, Dropdown,
                    DataTable, Pagination, Tabs, Empty/Error/Loading states
    shared/         Brand (Logo, StoreLogo, Awning), ProductImage, Rating, PriceDisplay,
                    SearchBar, Breadcrumbs, QuantitySelector, OrderStatus/Timeline
    shopper/        Navbar, Footer, ProductCard, ProductGrid, StoreCard, StoreHeader, Filters
    merchant/       Sidebar, MobileSidebar, StatCard, ChartCard, ProductForm
  layouts/          ShopperLayout, MerchantLayout, AuthLayout
  pages/shopper/    10 shopper pages
  pages/merchant/   10 merchant pages
```

## Multi-tenancy

- Public product queries are always scoped by `storeId` (`product.storeId === store.id`).
- Every merchant function in `merchantService` reads the tenant from the session, never from
  the URL. Opening another store's order or product returns 404 ("not available").
- At checkout, a cart containing items from several stores is split into one order per store.

## Connecting the NestJS backend

Every function in `src/services/api.ts` is annotated with its endpoint, for example:

```ts
/** GET /api/merchant/orders?… */
async list(query) { ... mock implementation ... }
```

Replace the body with the HTTP call and keep the signature:

```ts
async list(query) {
  return http<Paginated<Order>>(`/merchant/orders?${new URLSearchParams(query as Record<string, string>)}`)
}
```

Set the base URL in `.env`:

```
VITE_API_URL=http://localhost:3000/api
```

`http.ts` already sends `Authorization: Bearer <token>` from the session.
Search (`searchService.query`) returns results and facets in a shape that maps directly onto an
Elasticsearch query response.

## Arabic / English

- Language switcher in the shopper navbar, the merchant top bar and the sign-in pages. The choice is saved in `localStorage`.
- Arabic switches the whole layout to right-to-left (`<html dir="rtl">`); layout classes use logical properties (`ps-`, `me-`, `start-`, `text-start`) so every page mirrors correctly.
- Arabic uses IBM Plex Sans Arabic and Readex Pro; prices and dates use the Arabic locale with Latin digits.
- Translations live in `src/i18n/`: `ar-ui.ts` (interface) and `ar-data.ts` (stores, products, categories, specs).
  The English text is the key: `t('Add to cart')`, `t('Only {n} left', { n })`.
- Search understands both languages, so “سماعات” finds the headphones.

To translate a new string, wrap it in `t()` and add the Arabic line to `ar-ui.ts`.

## Images

Product and store photos come from Unsplash (free under the Unsplash License) and are listed in
`src/data/images.ts`. They need an internet connection. If a photo fails to load, the product shows
an illustrated tile in the store's colours instead, so no broken images appear. Merchants can
upload their own photo from the product form.

## Stack

React 19 · TypeScript · Vite · React Router · Tailwind CSS v4 · Lucide icons · Recharts
