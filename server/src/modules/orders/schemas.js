import { z } from 'zod';

export const checkoutBody = z.object({
  storeId: z.number()
    .int()
    .positive()
    .max(4294967295),

  shipping: z.object({
    city: z.string()
      .trim()
      .min(1, 'City is required')
      .max(80),

    countryCode: z.string()
      .trim()
      .length(2)
      .regex(/^[a-zA-Z]{2}$/, 'Use a two-letter country code')
      .transform((value) => value.toUpperCase()),

    phone: z.string()
      .trim()
      .min(1, 'Phone is required')
      .max(30),
  }),
});
export const listOrdersQuery = z.object({
  status: z.enum([
    'pending',
    'paid',
    'fulfilled',
    'shipped',
    'delivered',
    'cancelled',
    'refunded',
  ]).optional(),

  limit: z.coerce.number()
    .int()
    .min(1)
    .max(100)
    .default(20),

  cursor: z.string()
    .min(1)
    .max(200)
    .optional(),
});
export const idempotencyKey = z.string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9._~-]+$/);