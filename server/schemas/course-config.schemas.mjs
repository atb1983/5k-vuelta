import { z } from 'zod';

const latLng = z.object({ lat: z.number(), lng: z.number(), label: z.string().optional() });

export const singleCourseConfigSchema = z.object({
  course: z.object({
    slug: z.string().optional(),
    name: z.string().optional(),
    distanceKm: z.number().positive().optional(),
    laps: z.number().int().positive().optional(),
    terrain: z.string().optional(),
    surface: z.string().optional(),
    notes: z.array(z.string()).optional(),
  }).passthrough().optional(),
  safety: z.object({ bullets: z.array(z.string()).optional() }).passthrough().optional(),
  map: z.object({
    imageUrl: z.string().optional(),
    alt: z.string().optional(),
    externalRouteUrl: z.string().optional(),
    osm: z.object({
      enabled: z.boolean().optional(),
      center: z.object({ lat: z.number(), lng: z.number() }).optional(),
      zoom: z.number().optional(),
      start: latLng.optional(),
      finish: latLng.optional(),
      track: z.object({ format: z.string().optional(), data: z.any().nullable().optional() }).passthrough().optional(),
    }).passthrough().optional(),
  }).passthrough().optional(),
  description: z.object({ steps: z.array(z.string()).optional() }).passthrough().optional(),
  facilities: z.object({ bullets: z.array(z.string()).optional() }).passthrough().optional(),
  gettingThere: z.object({
    start: z.string().optional(),
    publicTransport: z.array(z.string()).optional(),
    onFoot: z.array(z.string()).optional(),
    byCar: z.array(z.string()).optional(),
  }).passthrough().optional(),
  postRunCoffee: z.object({ name: z.string().optional(), text: z.string().optional() }).passthrough().optional(),
  footer: z.object({
    sponsors: z.array(z.object({ name: z.string().optional(), logoUrl: z.string().optional(), url: z.string().optional() }).passthrough()).optional(),
    contact: z.object({ email: z.string().optional(), formUrl: z.string().optional() }).passthrough().optional(),
    social: z.object({ instagram: z.string().optional(), facebook: z.string().optional(), x: z.string().optional(), youtube: z.string().optional() }).passthrough().optional(),
    legal: z.object({ locality: z.string().optional(), province: z.string().optional() }).passthrough().optional(),
  }).passthrough().optional(),
}).passthrough();

export const courseConfigSchema = z.union([
  singleCourseConfigSchema,
  z.object({
    defaultCourseSlug: z.string().optional(),
    courses: z.array(singleCourseConfigSchema).min(1),
  }).passthrough(),
]);
