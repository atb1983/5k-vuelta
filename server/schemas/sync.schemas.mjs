import { z } from 'zod';
import { DEFAULT_VOLUNTEER_ROLE, formatVolunteerRoles } from '../../web/js/volunteer-roles.js';

export function isValidCalendarDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dateStr;
}

export function isValidEventDate(value) {
  const s = String(value || '').trim();
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(s);
  if (!m) return false;
  if (!isValidCalendarDate(m[1])) return false;
  if (m[2] !== undefined) {
    const hh = Number(m[2]);
    const mm = Number(m[3]);
    const ss = m[4] !== undefined ? Number(m[4]) : 0;
    if (hh > 23 || mm > 59 || ss > 59) return false;
  }
  return !Number.isNaN(Date.parse(s));
}

const eventDateSchema = z.string().trim().refine(isValidEventDate, { message: 'INVALID_DATE' });

export const finisherSchema = z.object({
  position: z.number().int().min(1),
  tokenCode: z.string().max(20).optional().default(''),
  runnerId: z.string().trim().max(20).optional().default(''),
  isUnknown: z.boolean().optional().default(false),
  timeSeconds: z.number().int().min(0).max(60 * 60 * 24),
});

export const volunteerEntrySchema = z.object({
  runnerId: z.string().trim().max(20).optional().default(''),
  name: z.string().trim().max(120).optional().default(''),
  role: z.string().trim().max(120).optional().default(DEFAULT_VOLUNTEER_ROLE).transform((v) => formatVolunteerRoles(v)),
}).refine((v) => v.runnerId || v.name, { message: 'VOLUNTEER_ID_OR_NAME_REQUIRED' });

const checklistAtSchema = z.string().trim().max(40).optional().default('');
const preStartChecklistSchema = z.object({
  routeReviewedAt: checklistAtSchema,
  volunteersAssignedAt: checklistAtSchema,
  timerAssignedAt: checklistAtSchema,
  scannerReadyAt: checklistAtSchema,
}).optional().default({ routeReviewedAt: '', volunteersAssignedAt: '', timerAssignedAt: '', scannerReadyAt: '' });

const eventPayloadFields = {
  editionNumber: z.number().int().min(1),
  courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
  simulated: z.boolean().optional().default(false),
  date: eventDateSchema,
  timezone: z.string().trim().min(1).max(64).optional().default('Europe/Madrid'),
  locationName: z.string().trim().max(120).optional().default('5K La Vuelta Verde'),
  distanceKm: z.number().positive().max(100).optional().default(5),
  volunteersCount: z.number().int().min(0).max(500).optional().default(0),
  volunteers: z.array(volunteerEntrySchema).max(500).optional().default([]),
  recordedByRunnerId: z.string().trim().max(20).optional().default(''),
  notes: z.string().max(1000).optional().default(''),
  reviewerNotes: z.string().max(1000).optional().default(''),
  preStartChecklist: preStartChecklistSchema,
  finishers: z.array(finisherSchema).max(5000),
};

export const syncEventSchema = z.object({
  draftId: z.string().trim().min(1).max(100),
  ...eventPayloadFields,
});

export const adminEventUpdateSchema = z.object({
  draftId: z.string().trim().min(1).max(100).optional(),
  ...eventPayloadFields,
  // Admin corrections must not silently fall back to the default course.
  courseSlug: z.string().trim().min(1).max(80).optional(),
});
