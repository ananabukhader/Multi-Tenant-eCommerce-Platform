import { z } from 'zod';

export const listStoresQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
});

export const storeSlugParams = z.object({
  slug: z.string().trim().min(1).max(120),
});
