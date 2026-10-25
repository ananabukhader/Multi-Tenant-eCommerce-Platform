import type { Merchant, Store } from '@/types'
import { storeCover } from './images'

const baseStores: Store[] = [
  {
    id: 'store-001', slug: 'techzone', merchantId: 'merch-001', name: 'TechZone', monogram: 'TZ',
    tagline: 'Audio, laptops and everyday tech, tested before it ships.',
    description: 'TechZone is a small team of engineers in Ramallah who stock the gear they use themselves. Every device is bench-tested before dispatch and backed by a two-year warranty.',
    category: 'Electronics', color: '#1f5fbf', tint: '#e9f0fc', rating: 4.8, reviewCount: 6810, followers: 24300,
    location: 'Ramallah', since: 2019, featured: true, shippingNote: 'Free delivery over $75',
    email: 'hello@techzone.store', phone: '+970 59 123 4567', address: 'Al-Irsal St 14, Ramallah',
    currency: 'USD', timezone: 'Asia/Hebron', status: 'active',
    productCategories: ['Audio', 'Computers', 'Phones', 'Wearables', 'Accessories'],
  },
  {
    id: 'store-002', slug: 'maison-linen', merchantId: 'merch-002', name: 'Maison Linen', monogram: 'ML',
    tagline: 'Slow-made bedding, lighting and objects for calm homes.',
    description: 'Natural fibres, honest materials and pieces that age well. Maison Linen works directly with weavers and woodworkers across the Mediterranean.',
    category: 'Home & Living', color: '#9a6b4f', tint: '#f6efe9', rating: 4.9, reviewCount: 2140, followers: 11800,
    location: 'Haifa', since: 2020, featured: true, shippingNote: 'Ships in 2–4 days',
    email: 'studio@maisonlinen.co', phone: '+972 4 555 0192', address: 'Masada St 31, Haifa',
    currency: 'USD', timezone: 'Asia/Jerusalem', status: 'active',
    productCategories: ['Bedding', 'Lighting', 'Furniture', 'Bath', 'Decor'],
  },
  {
    id: 'store-003', slug: 'atlas-outdoor', merchantId: 'merch-003', name: 'Atlas Outdoor', monogram: 'AO',
    tagline: 'Trail-ready packs, shelters and footwear.',
    description: 'Gear chosen by guides who spend 200 days a year outside. If it fails on the trail, Atlas repairs or replaces it.',
    category: 'Outdoor', color: '#2f6b4f', tint: '#e8f3ec', rating: 4.7, reviewCount: 3390, followers: 15600,
    location: 'Amman', since: 2018, featured: true, shippingNote: 'Free returns for 60 days',
    email: 'crew@atlasoutdoor.com', phone: '+962 6 555 2210', address: 'Rainbow St 8, Amman',
    currency: 'USD', timezone: 'Asia/Amman', status: 'active',
    productCategories: ['Packs', 'Camping', 'Footwear', 'Navigation', 'Lighting'],
  },
  {
    id: 'store-004', slug: 'bloom-and-co', merchantId: 'merch-004', name: 'Bloom & Co', monogram: 'B&',
    tagline: 'Clean skincare made in small batches.',
    description: 'Formulas built around a few proven ingredients, mixed in small batches and dated by hand so you always know how fresh they are.',
    category: 'Beauty', color: '#b4506f', tint: '#fbecf1', rating: 4.8, reviewCount: 5120, followers: 31200,
    location: 'Beirut', since: 2021, featured: true, shippingNote: 'Free samples with every order',
    email: 'care@bloomandco.shop', phone: '+961 1 555 870', address: 'Gemmayzeh 22, Beirut',
    currency: 'USD', timezone: 'Asia/Beirut', status: 'active',
    productCategories: ['Skincare', 'Fragrance', 'Body', 'Sets'],
  },
  {
    id: 'store-005', slug: 'paper-trail', merchantId: 'merch-005', name: 'Paper Trail', monogram: 'PT',
    tagline: 'Notebooks, pens and art supplies for people who make things.',
    description: 'A stationery shop run by two illustrators. Everything is something they would happily use in their own sketchbooks.',
    category: 'Books & Stationery', color: '#a06c12', tint: '#fbf3e2', rating: 4.9, reviewCount: 1870, followers: 8900,
    location: 'Nablus', since: 2017, featured: false, shippingNote: 'Gift wrapping available',
    email: 'hi@papertrail.studio', phone: '+970 9 238 4410', address: 'Old City, Nablus',
    currency: 'USD', timezone: 'Asia/Hebron', status: 'active',
    productCategories: ['Notebooks', 'Writing', 'Art Supplies', 'Books', 'Desk'],
  },
  {
    id: 'store-006', slug: 'roast-republic', merchantId: 'merch-006', name: 'Roast Republic', monogram: 'RR',
    tagline: 'Specialty coffee roasted every Tuesday.',
    description: 'Single-origin beans roasted weekly and shipped within 48 hours, plus the brewing gear to make the most of them.',
    category: 'Food & Drink', color: '#7a4a2a', tint: '#f4ebe4', rating: 4.9, reviewCount: 4410, followers: 19400,
    location: 'Bethlehem', since: 2016, featured: true, shippingNote: 'Roasted to order',
    email: 'beans@roastrepublic.coffee', phone: '+970 2 277 9031', address: 'Star St 5, Bethlehem',
    currency: 'USD', timezone: 'Asia/Hebron', status: 'active',
    productCategories: ['Coffee', 'Equipment', 'Tea', 'Bakery'],
  },
  {
    id: 'store-007', slug: 'stride-athletics', merchantId: 'merch-007', name: 'Stride Athletics', monogram: 'SA',
    tagline: 'Running and training kit for everyday athletes.',
    description: 'Performance apparel and equipment tested by a run club of 400 members. Free gait advice with every pair of shoes.',
    category: 'Fashion', color: '#2a2a33', tint: '#eeeef1', rating: 4.6, reviewCount: 2760, followers: 13100,
    location: 'Jaffa', since: 2020, featured: false, shippingNote: '30-day run test',
    email: 'team@stride.run', phone: '+972 3 555 6612', address: 'Yefet St 40, Jaffa',
    currency: 'USD', timezone: 'Asia/Jerusalem', status: 'active',
    productCategories: ['Running', 'Training', 'Apparel', 'Accessories'],
  },
  {
    id: 'store-008', slug: 'little-sprout', merchantId: 'merch-008', name: 'Little Sprout', monogram: 'LS',
    tagline: 'Wooden toys and organic basics for little ones.',
    description: 'Non-toxic toys, organic cotton and books picked by early-years teachers. Every toy is safety-certified.',
    category: 'Kids & Toys', color: '#d06a24', tint: '#fdf0e5', rating: 4.8, reviewCount: 1590, followers: 7400,
    location: 'Jerusalem', since: 2022, featured: false, shippingNote: 'Eco packaging',
    email: 'hello@littlesprout.kids', phone: '+970 2 628 1180', address: 'Salah Eddin St 17, Jerusalem',
    currency: 'USD', timezone: 'Asia/Hebron', status: 'active',
    productCategories: ['Toys', 'Learning', 'Baby', 'Outdoor Play'],
  },
]

export const stores: Store[] = baseStores.map((s) => ({ ...s, coverImage: storeCover(s.id) }))

/** One merchant account owns exactly one store (tenant). */
export const merchants: Merchant[] = stores.map((s, i) => ({
  id: s.merchantId,
  storeId: s.id,
  email: s.email,
  name: ['Omar Khalil', 'Sara Mansour', 'Yousef Nasser', 'Maya Haddad', 'Rami Saleh', 'Hala Odeh', 'Adam Levi', 'Nour Barghouti'][i],
}))

export const storeCategories = Array.from(new Set(stores.map((s) => s.category)))
