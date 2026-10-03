import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/context/AuthContext'
import { CartProvider } from '@/context/CartContext'
import { ToastProvider } from '@/context/ToastContext'
import { ShopperLayout } from '@/layouts/ShopperLayout'
import { MerchantLayout } from '@/layouts/MerchantLayout'
import { LoadingState } from '@/components/ui'

// Shopper
const HomePage = lazy(() => import('@/pages/shopper/HomePage'))
const StoresPage = lazy(() => import('@/pages/shopper/StoresPage'))
const StorefrontPage = lazy(() => import('@/pages/shopper/StorefrontPage'))
const ProductListingPage = lazy(() => import('@/pages/shopper/ProductListingPage'))
const ProductDetailsPage = lazy(() => import('@/pages/shopper/ProductDetailsPage'))
const SearchPage = lazy(() => import('@/pages/shopper/SearchPage'))
const CartPage = lazy(() => import('@/pages/shopper/CartPage'))
const CheckoutPage = lazy(() => import('@/pages/shopper/CheckoutPage'))
const OrderSuccessPage = lazy(() => import('@/pages/shopper/OrderSuccessPage'))
const MyOrdersPage = lazy(() => import('@/pages/shopper/MyOrdersPage'))
// Merchant
const LoginPage = lazy(() => import('@/pages/merchant/LoginPage'))
const RegisterPage = lazy(() => import('@/pages/merchant/RegisterPage'))
const DashboardPage = lazy(() => import('@/pages/merchant/DashboardPage'))
const OrdersPage = lazy(() => import('@/pages/merchant/OrdersPage'))
const OrderDetailsPage = lazy(() => import('@/pages/merchant/OrderDetailsPage'))
const ProductsPage = lazy(() => import('@/pages/merchant/ProductsPage'))
const ProductEditorPage = lazy(() => import('@/pages/merchant/ProductEditorPage'))
const AnalyticsPage = lazy(() => import('@/pages/merchant/AnalyticsPage'))
const SettingsPage = lazy(() => import('@/pages/merchant/SettingsPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Suspense fallback={<LoadingState />}>
              <Routes>
                <Route element={<ShopperLayout />}>
                  <Route index element={<HomePage />} />
                  <Route path="stores" element={<StoresPage />} />
                  <Route path="store/:storeId" element={<StorefrontPage />} />
                  <Route path="store/:storeId/products" element={<ProductListingPage />} />
                  <Route path="store/:storeId/product/:productId" element={<ProductDetailsPage />} />
                  <Route path="search" element={<SearchPage />} />
                  <Route path="cart" element={<CartPage />} />
                  <Route path="checkout" element={<CheckoutPage />} />
                  <Route path="order-success/:orderId" element={<OrderSuccessPage />} />
                  <Route path="orders" element={<MyOrdersPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>

                <Route path="merchant/login" element={<LoginPage />} />
                <Route path="merchant/register" element={<RegisterPage />} />
                <Route path="merchant" element={<MerchantLayout />}>
                  <Route index element={<Navigate to="dashboard" replace />} />
                  <Route path="dashboard" element={<DashboardPage />} />
                  <Route path="orders" element={<OrdersPage />} />
                  <Route path="orders/:orderId" element={<OrderDetailsPage />} />
                  <Route path="products" element={<ProductsPage />} />
                  <Route path="products/new" element={<ProductEditorPage />} />
                  <Route path="products/:productId/edit" element={<ProductEditorPage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>
              </Routes>
            </Suspense>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
