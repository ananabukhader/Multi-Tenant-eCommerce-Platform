import { z } from 'zod';

export const productParams = z.object({
  productId: z.coerce.number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER),
});

export const quantityBody = z.object({
  quantity: z.number()
    .int()
    .min(1)
    .max(65535),
});