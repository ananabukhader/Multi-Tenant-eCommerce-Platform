import { z } from 'zod';

const limit = z.coerce.number().int().min(1).max(100).default(20);
const q = z.string().trim().max(100).optional();
const cursor = z.string().max(200).optional();

export const storeIdParams = z.object({ storeId: z.coerce.number().int().positive() });
export const accountIdParams = z.object({ accountId: z.coerce.number().int().positive() });

export const storesQuery = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  q,
  limit,
  cursor,
});

export const accountsQuery = z.object({
  role: z.enum(['customer', 'merchant', 'admin']).optional(),
  q,
  active: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  limit,
  cursor,
});

export const storeStatusBody = z.object({ status: z.enum(['active', 'suspended']) });
export const accountActiveBody = z.object({ active: z.boolean() });
