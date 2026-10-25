import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { CartItem, Product, Store } from '@/types'
import { productService, storeService } from '@/services/api'
import { shippingFor } from '@/lib/utils'

const KEY = 'souqly.cart'

export interface CartLine extends CartItem {
  product: Product
  store: Store | undefined
  lineTotal: number
}

interface CartApi {
  items: CartItem[]
  lines: CartLine[]
  count: number
  subtotal: number
  shipping: number
  total: number
  add: (product: Product, quantity?: number) => void
  update: (productId: string, quantity: number) => void
  remove: (productId: string) => void
  clear: () => void
}

const CartContext = createContext<CartApi | null>(null)

function read(): CartItem[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as CartItem[]
  } catch {
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(read)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items))
    } catch {
      /* ignore */
    }
  }, [items])

  const add = useCallback((product: Product, quantity = 1) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id)
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: Math.min(product.stock, i.quantity + quantity) } : i,
        )
      }
      return [...prev, { productId: product.id, storeId: product.storeId, quantity: Math.min(product.stock, quantity) }]
    })
  }, [])

  const update = useCallback((productId: string, quantity: number) => {
    setItems((prev) => prev.map((i) => (i.productId === productId ? { ...i, quantity: Math.max(1, quantity) } : i)))
  }, [])

  const remove = useCallback((productId: string) => setItems((prev) => prev.filter((i) => i.productId !== productId)), [])
  const clear = useCallback(() => setItems([]), [])

  const value = useMemo<CartApi>(() => {
    const lines: CartLine[] = items
      .map((i) => {
        const product = productService.peek(i.productId)
        if (!product) return null
        return { ...i, product, store: storeService.peek(i.storeId), lineTotal: product.price * i.quantity }
      })
      .filter((l): l is CartLine => l !== null)
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0)
    // Shipping is charged per store, mirroring how the order is split per tenant.
    const perStore = new Map<string, number>()
    lines.forEach((l) => perStore.set(l.storeId, (perStore.get(l.storeId) ?? 0) + l.lineTotal))
    const shipping = [...perStore.values()].reduce((s, v) => s + shippingFor(v), 0)
    return {
      items,
      lines,
      count: lines.reduce((s, l) => s + l.quantity, 0),
      subtotal,
      shipping,
      total: subtotal + shipping,
      add,
      update,
      remove,
      clear,
    }
  }, [items, add, update, remove, clear])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
