import { z } from 'zod';

const limit = z.coerce.number().int().min(1).max(100).default(20);
const cursor = z.string().max(200).optional();

export const listStoresQuery = z.object({ limit, cursor });

export const storeSlugParams = z.object({
  slug: z.string().trim().min(1).max(120),
});

export const listProductsQuery = z.object({
  category: z.string().trim().min(1).max(60).optional(),
  storeId: z.coerce.number().int().positive().optional(),
  limit,
  cursor,
});

export const productIdParams = z.object({
  productId: z.coerce.number().int().positive(),
});
