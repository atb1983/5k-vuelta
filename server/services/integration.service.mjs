import crypto from 'node:crypto';
import { loadCourses } from './courses.service.mjs';

export const DEFAULT_COURSE_SLUG = 'ciudad-real-playa-park';
export const INTEGRATION_KEY_LABEL_MIN = 2;
export const INTEGRATION_KEY_LABEL_MAX = 80;
export const MAX_ACTIVE_INTEGRATION_KEYS = 10;
export const MAX_TOTAL_INTEGRATION_KEYS = 50;
export const INTEGRATION_KEY_LABEL_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._&()\/:+-]*$/u;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeIntegrationKeyLabel(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function validateIntegrationKeyLabel(value) {
  const label = normalizeIntegrationKeyLabel(value);
  if (label.length < INTEGRATION_KEY_LABEL_MIN) return { ok: false, code: 'LABEL_TOO_SHORT' };
  if (label.length > INTEGRATION_KEY_LABEL_MAX) return { ok: false, code: 'LABEL_TOO_LONG' };
  if (!INTEGRATION_KEY_LABEL_RE.test(label)) return { ok: false, code: 'LABEL_INVALID_CHARS' };
  return { ok: true, label };
}

export function hashIntegrationKey(secret) {
  return crypto.createHash('sha256').update(String(secret || '')).digest('hex');
}

export function timingSafeEqualString(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
}

export function generateIntegrationKeyMaterial() {
  const keyId = crypto.randomBytes(8).toString('hex');
  const secret = `5kv_${crypto.randomBytes(32).toString('base64url')}`;
  const prefix = `${secret.slice(0, 8)}…`;
  const masked = `${secret.slice(0, 10)}…${secret.slice(-4)}`;
  return { keyId, secret, keyPrefix: prefix, keyMasked: masked, keyHash: hashIntegrationKey(secret) };
}

export function bearerTokenFromRequest(req) {
  const raw = req?.headers?.authorization;
  const value = Array.isArray(raw) ? raw[0] : raw;
  const match = /^Bearer\s+(.+)$/i.exec(String(value || '').trim());
  return match ? match[1].trim() : '';
}

export function isIsoDate(value) {
  return ISO_DATE.test(String(value || ''));
}

export function isoDate(value) {
  if (typeof value === 'string' && ISO_DATE.test(value)) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

// Next `count` Saturdays from `fromDate` (inclusive) in UTC date arithmetic.
export function upcomingSaturdays(fromDate = new Date(), count = 8) {
  const base = new Date(fromDate);
  if (Number.isNaN(base.getTime())) return [];
  base.setUTCHours(0, 0, 0, 0);
  const delta = (6 - base.getUTCDay() + 7) % 7;
  base.setUTCDate(base.getUTCDate() + delta);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(base.toISOString().slice(0, 10));
    base.setUTCDate(base.getUTCDate() + 7);
  }
  return out;
}

export function courseCatalog() {
  const courses = loadCourses();
  if (courses.length) {
    return courses.map((c) => ({
      slug: String(c.slug || c.id || DEFAULT_COURSE_SLUG).toLowerCase(),
      name: String(c.name || c.slug || '5K La Vuelta Verde'),
      distanceKm: Number(c.distanceKm) > 0 ? Number(c.distanceKm) : 5,
    }));
  }
  return [{ slug: DEFAULT_COURSE_SLUG, name: '5K La Vuelta Verde', distanceKm: 5 }];
}

export function resolveCourse(slug = '') {
  const wanted = String(slug || '').trim().toLowerCase();
  const courses = courseCatalog();
  if (!wanted) return courses[0];
  return courses.find((c) => c.slug === wanted) || null;
}

export function placeFromCourseName(name) {
  const first = String(name || '').split(' - ')[0].trim();
  return first || '';
}

export function effectivePublicStatus(event, statusRecord = null) {
  const eventState = event?.publicStatus && event.publicStatus !== 'normal' ? event.publicStatus : '';
  const state = eventState || statusRecord?.state || 'normal';
  const rawMessage = eventState
    ? (event.publicStatusMessage || '')
    : (statusRecord?.state && statusRecord.state !== 'normal' ? (statusRecord.message || '') : '');
  return { state, message: state === 'normal' ? '' : rawMessage };
}

export function statusForRacesBot(state) {
  return state === 'cancelled' ? 'cancelada' : 'confirmada';
}

export function buildPublishedEventItem(event, { course = null, statusRecord = null } = {}) {
  const courseSlug = String(event.courseSlug || course?.slug || DEFAULT_COURSE_SLUG).toLowerCase();
  const courseName = course?.name || event.locationName || '5K La Vuelta Verde';
  const date = isoDate(event.date);
  const { state, message } = effectivePublicStatus(event, statusRecord);
  const editionNumber = Number(event.editionNumber) || null;
  const finishers = Array.isArray(event.finishers) ? event.finishers : [];
  const place = placeFromCourseName(courseName);
  const name = editionNumber
    ? `5K La Vuelta Verde #${editionNumber} · ${courseName}`
    : `5K La Vuelta Verde · ${courseName} · ${date}`;
  const externalId = `5k-verde:${courseSlug}:${date}`;
  return {
    id: externalId,
    externalId,
    type: 'result',
    courseSlug,
    courseName,
    editionNumber,
    nombre: name,
    name,
    date,
    startAt: date,
    timezone: event.timezone || 'Europe/Madrid',
    municipio: place,
    provincia: place,
    locationName: event.locationName || courseName,
    distanceKm: Number(event.distanceKm) || course?.distanceKm || 5,
    distanciasKm: [Number(event.distanceKm) || course?.distanceKm || 5],
    tipo: 'trail',
    estado: statusForRacesBot(state),
    status: state,
    publicStatus: state,
    statusMessage: message,
    publicStatusMessage: message,
    hasResults: finishers.length > 0,
    finishersCount: finishers.length,
    simulated: Boolean(event.simulated),
    resultPath: editionNumber
      ? `/api/5k-verde/integrations/events/${editionNumber}?courseSlug=${encodeURIComponent(courseSlug)}`
      : null,
  };
}

export function buildScheduledEventItem({ course, date, statusRecord = null } = {}) {
  const courseSlug = String(course?.slug || DEFAULT_COURSE_SLUG).toLowerCase();
  const courseName = course?.name || '5K La Vuelta Verde';
  const { state, message } = effectivePublicStatus(null, statusRecord);
  const place = placeFromCourseName(courseName);
  const externalId = `5k-verde:${courseSlug}:${date}`;
  const name = `5K La Vuelta Verde · ${courseName} · ${date}`;
  return {
    id: externalId,
    externalId,
    type: 'scheduled',
    courseSlug,
    courseName,
    editionNumber: null,
    nombre: name,
    name,
    date,
    startAt: date,
    timezone: 'Europe/Madrid',
    municipio: place,
    provincia: place,
    locationName: courseName,
    distanceKm: Number(course?.distanceKm) || 5,
    distanciasKm: [Number(course?.distanceKm) || 5],
    tipo: 'trail',
    estado: statusForRacesBot(state),
    status: state,
    publicStatus: state,
    statusMessage: message,
    publicStatusMessage: message,
    hasResults: false,
    finishersCount: 0,
    simulated: false,
    resultPath: null,
  };
}
