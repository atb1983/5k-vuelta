import { z } from 'zod';

export const runnerIdSchema = z.string().trim().min(3).max(20).regex(/^[a-zA-Z0-9_-]+$/);
export const emailSchema = z.string().trim().email().max(254);

export const registerSchema = z.object({
  email: emailSchema,
  password: z.string().min(8).max(200),
  acceptTerms: z.literal(true),
  turnstileToken: z.string().max(2048).optional().default(''),
});

export const loginSchema = z.object({
  email: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(200),
});
