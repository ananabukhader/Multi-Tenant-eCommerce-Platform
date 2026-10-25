import { z } from 'zod';

export const idParams = z.object({ productId: z.coerce.number().int().positive() });
export const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});
export const stockBody = z.object({ stockQuantity: z.number().int().min(0) });
