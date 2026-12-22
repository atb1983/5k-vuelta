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
  website: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional()),
  stravaUrl: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional()),
  logoUrl: z.string().trim().max(500).optional(),
  active: z.boolean().optional(),
}).strict();

export const clubUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  slug: z.string().trim().max(90).optional(),
  type: z.enum(['running', 'athletics', 'trail', 'other']).optional(),
  location: z.string().trim().max(120).optional(),
  website: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional()),
  stravaUrl: z.preprocess((v) => (v === undefined ? undefined : normUrl(v)), z.string().trim().max(254).optional()),
  logoUrl: z.string().trim().max(500).optional(),
  active: z.boolean().optional(),
}).strict();
