import { z } from 'zod';

const normUrl = (v) => {
  const s = String(v || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
};

export const clubCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  slug: z.string().trim().max(90).optional(),
  type: z.enum(['running', 'athletics', 'trail', 'other']).optional(),
  location: z.string().trim().max(120).optional(),
  description: z.string().trim().max(600).optional(),
  website: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional()),
  stravaUrl: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional()),
  logoUrl: z.string().trim().max(500).optional(),
  active: z.boolean().optional(),
}).strict();

export const clubVerificationRequestCreateSchema = z.object({
  requestedSlug: z.string().trim().max(90).regex(/^[a-z0-9-]*$/, { message: 'INVALID_SLUG' }).optional().default(''),
  clubName: z.string().trim().min(1).max(80),
  type: z.enum(['running', 'athletics', 'trail', 'other']).optional().default('running'),
  location: z.string().trim().max(120).optional().default(''),
  description: z.string().trim().max(600).optional().default(''),
  website: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional().default('')),
  stravaUrl: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional().default('')),
  logoUrl: z.string().trim().max(500).optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
}).strict();

export const clubVerificationRequestEditSchema = clubVerificationRequestCreateSchema.omit({ requestedSlug: true });

export const clubVerificationRequestStatusSchema = z.object({
  status: z.enum(['accepted', 'declined']),
  reviewNote: z.string().trim().max(500).optional().default(''),
  notify: z.boolean().optional().default(false),
});

export const clubUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  slug: z.string().trim().max(90).optional(),
  type: z.enum(['running', 'athletics', 'trail', 'other']).optional(),
  location: z.string().trim().max(120).optional(),
  description: z.string().trim().max(600).optional(),
  website: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional()),
  stravaUrl: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional()),
  logoUrl: z.string().trim().max(500).optional(),
  active: z.boolean().optional(),
}).strict();
