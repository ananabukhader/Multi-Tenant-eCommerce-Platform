import { BookOpen, Blocks, Coffee, Cpu, Mountain, Shirt, Sofa, Sparkles } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { StoreCategory } from '@/types'

export const storeCategoryMeta: Record<StoreCategory, { icon: LucideIcon; blurb: string }> = {
  Electronics: { icon: Cpu, blurb: 'Audio, laptops, phones' },
  'Home & Living': { icon: Sofa, blurb: 'Linen, lighting, furniture' },
  Outdoor: { icon: Mountain, blurb: 'Packs, tents, trail shoes' },
  Beauty: { icon: Sparkles, blurb: 'Skincare and fragrance' },
  'Books & Stationery': { icon: BookOpen, blurb: 'Notebooks, pens, art' },
  'Food & Drink': { icon: Coffee, blurb: 'Coffee, tea, bakery' },
  Fashion: { icon: Shirt, blurb: 'Running and training kit' },
  'Kids & Toys': { icon: Blocks, blurb: 'Wooden toys, baby basics' },
}

export const allStoreCategories = Object.keys(storeCategoryMeta) as StoreCategory[]
