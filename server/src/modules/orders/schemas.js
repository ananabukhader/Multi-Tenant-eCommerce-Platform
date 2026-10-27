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