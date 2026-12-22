import { z } from 'zod';

export const clubCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(['aficionados', 'atletismo', 'otro']).optional(),
  location: z.string().trim().max(120).optional(),
  website: z.string().trim().max(254).optional(),
  logoUrl: z.string().trim().max(500).optional(),
}).strict();

export const clubUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  type: z.enum(['aficionados', 'atletismo', 'otro']).optional(),
  location: z.string().trim().max(120).optional(),
  website: z.string().trim().max(254).optional(),
  logoUrl: z.string().trim().max(500).optional(),
}).strict();
