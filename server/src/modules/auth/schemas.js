import { z } from 'zod';

const email = z.string().trim().toLowerCase().email().max(190);

export const registerBody = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  email,
  password: z.string().min(8).max(72), // bcrypt only uses the first 72 bytes
  phone: z.string().trim().max(30).optional(),
  countryCode: z.string().trim().length(2).toUpperCase().default('PS'),
});

export const loginBody = z.object({
  email,
  password: z.string().min(1).max(200),
});

export const activeStoreBody = z.object({ storeId: z.number().int().positive() });
