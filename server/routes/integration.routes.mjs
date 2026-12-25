import express from 'express';
import { z } from 'zod';
import { createSimpleRateLimit } from '../middleware/rate-limit.mjs';
import { createRateLimitStore } from '../middleware/rate-limit-store.mjs';
import { createFieldAuthMiddleware } from '../middleware/field-auth.mjs';
import { integrationKeysRepo } from '../repositories/integration-keys.repo.mjs';
import { eventsRepo as defaultEventsRepo } from '../repositories/events.repo.mjs';
import { auditRepo } from '../repositories/audit.repo.mjs';
import { FiveKVerdeEventStatus } from '../models/FiveKVerdeEventStatus.mjs';
import { getFiveKReadyState } from '../db.mjs';
import { logFiveKEvent } from '../services/log.service.mjs';
import { eventDetailDto } from './public.routes.mjs';
import {
  DEFAULT_COURSE_SLUG,
  bearerTokenFromRequest,
  buildPublishedEventItem,
  buildScheduledEventItem,
  courseCatalog,
  effectivePublicStatus,
  generateIntegrationKeyMaterial,
  hashIntegrationKey,
  INTEGRATION_KEY_LABEL_MAX,
  INTEGRATION_KEY_LABEL_MIN,
  INTEGRATION_KEY_LABEL_RE,
  isIsoDate,
  isoDate,
  MAX_ACTIVE_INTEGRATION_KEYS,
  MAX_TOTAL_INTEGRATION_KEYS,
  normalizeIntegrationKeyLabel,
  resolveCourse,
  timingSafeEqualString,
  upcomingSaturdays,
} from '../services/integration.service.mjs';

const COURSE_RE = /^[a-z0-9-]{1,80}$/;
const KEY_ID_RE = /^[a-f0-9]{16}$/;

const KeyCreateBody = z.object({
  label: z.preprocess(
    (value) => (typeof value === 'string' ? normalizeIntegrationKeyLabel(value) : value),
    z.string()
      .min(INTEGRATION_KEY_LABEL_MIN, 'LABEL_TOO_SHORT')
      .max(INTEGRATION_KEY_LABEL_MAX, 'LABEL_TOO_LONG')
      .regex(INTEGRATION_KEY_LABEL_RE, 'LABEL_INVALID_CHARS')
  ),
});

const ListQuery = z.object({
  courseSlug: z.string().trim().max(80).optional(),
  scope: z.enum(['all', 'past', 'upcoming']).default('all'),
  status: z.enum(['normal', 'warning', 'cancelled']).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
  upcomingLimit: z.coerce.number().int().min(0).max(24).default(8),
  includeSimulated: z.preprocess(
    (value) => value === true || value === 'true' || value === '1' || value === 1,
    z.boolean()
  ).optional(),
});

const ResultsQuery = z.object({
  courseSlug: z.string().trim().max(80).optional(),
  status: z.enum(['normal', 'warning', 'cancelled']).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});

function normalizeCourseQuery(value) {
  const slug = String(value || '').trim().toLowerCase();
  if (!slug) return { ok: true, slug: '' };
  if (!COURSE_RE.test(slug)) return { ok: false };
  return { ok: true, slug };
}

function validateDateRange(query) {
  const from = query.from || '';
  const to = query.to || '';
  if (from && !isIsoDate(from)) return { ok: false, code: 'INVALID_DATE' };
  if (to && !isIsoDate(to)) return { ok: false, code: 'INVALID_DATE' };
  if (from && to && from > to) return { ok: false, code: 'INVALID_DATE_RANGE' };
  return { ok: true, from, to };
}

export function createIntegrationRoutes(deps = {}) {
  const router = express.Router();
  const env = deps.env || process.env;
  const requireAdminFieldAuth = deps.requireAdminFieldAuth || createFieldAuthMiddleware(env).requireAdminFieldAuth;
  const keys = deps.integrationKeysRepo || integrationKeysRepo;
  const audit = deps.auditRepo || auditRepo;
  const events = deps.eventsRepo || defaultEventsRepo;
  const StatusModel = deps.statusModel || FiveKVerdeEventStatus;
  const isDbReady = deps.isDbReady || (() => getFiveKReadyState() === 1);
  const rateStore = createRateLimitStore(env);
  const onRateLimited = () => logFiveKEvent('rate_limit.blocked', { code: 'RATE_LIMITED' });
  const adminLimit = createSimpleRateLimit({ windowMs: 60_000, max: 60, keyPrefix: '5kv-admin-write', store: rateStore, onLimited: onRateLimited });
  const adminReadLimit = createSimpleRateLimit({ windowMs: 60_000, max: 240, keyPrefix: '5kv-admin-read', store: rateStore, onLimited: onRateLimited });
  const integrationLimit = createSimpleRateLimit({ windowMs: 60_000, max: 120, keyPrefix: '5kv-integration', store: rateStore, onLimited: onRateLimited });
  const integrationKeyLimit = createSimpleRateLimit({
    windowMs: 60_000,
    max: 120,
    keyPrefix: '5kv-integration-key',
    store: rateStore,
    onLimited: onRateLimited,
    getKey: (req) => req.integrationKey?.id || '',
  });

  /* ---- Admin key management (session cookie + CSRF + admin role) ---- */
  router.get('/admin/integration-keys', requireAdminFieldAuth, adminReadLimit, async (_req, res) => {
    try {
      if (!isDbReady()) return res.status(503).json({ ok: false, error: 'DB_NOT_READY' });
      const rows = await keys.list();
      return res.json({ ok: true, keys: rows });
    } catch {
      logFiveKEvent('admin.integration_keys_failed', { code: 'KEYS_LIST_FAILED' });
      return res.status(500).json({ ok: false, error: 'KEYS_LIST_FAILED' });
    }
  });

  router.post('/admin/integration-keys', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsed = KeyCreateBody.safeParse(req.body || {});
    if (!parsed.success) {
      const issue = parsed.error.issues?.[0]?.message;
      const code = ['LABEL_TOO_SHORT', 'LABEL_TOO_LONG', 'LABEL_INVALID_CHARS'].includes(issue) ? issue : 'INVALID_BODY';
      return res.status(400).json({ ok: false, error: code });
    }
    const label = parsed.data.label;
    try {
      if (!isDbReady()) return res.status(503).json({ ok: false, error: 'DB_NOT_READY' });
      const [activeCount, totalCount, existing] = await Promise.all([
        keys.countActive(),
        keys.countAll(),
        keys.findActiveByLabel(label),
      ]);
      if (activeCount >= MAX_ACTIVE_INTEGRATION_KEYS) return res.status(409).json({ ok: false, error: 'ACTIVE_KEYS_LIMIT', maxActive: MAX_ACTIVE_INTEGRATION_KEYS });
      if (totalCount >= MAX_TOTAL_INTEGRATION_KEYS) return res.status(409).json({ ok: false, error: 'TOTAL_KEYS_LIMIT', maxTotal: MAX_TOTAL_INTEGRATION_KEYS });
      if (existing) return res.status(409).json({ ok: false, error: 'LABEL_IN_USE' });
      const material = generateIntegrationKeyMaterial();
      const key = await keys.create({
        keyId: material.keyId,
        label,
        keyPrefix: material.keyPrefix,
        keyMasked: material.keyMasked,
        keyHash: material.keyHash,
        active: true,
        createdByRunnerId: req.fivekField?.runnerId || '',
      });
      try {
        await audit.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'integration.key_create',
          targetType: 'integration_key',
          targetId: key.id,
          summary: `Admin created integration API key "${key.label}"`,
          metadata: { keyId: key.id, label: key.label },
        });
      } catch { /* audit failures must not expose or block key creation */ }
      // The full key is returned once and never stored in plaintext.
      return res.status(201).json({ ok: true, key: { ...key, key: material.secret } });
    } catch {
      logFiveKEvent('admin.integration_key_create_failed', { code: 'KEY_CREATE_FAILED' });
      return res.status(500).json({ ok: false, error: 'KEY_CREATE_FAILED' });
    }
  });

  router.delete('/admin/integration-keys/:id', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const keyId = String(req.params.id || '');
    if (!KEY_ID_RE.test(keyId)) return res.status(400).json({ ok: false, error: 'INVALID_KEY_ID' });
    try {
      if (!isDbReady()) return res.status(503).json({ ok: false, error: 'DB_NOT_READY' });
      const key = await keys.revoke(keyId);
      if (!key) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await audit.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'integration.key_revoke',
          targetType: 'integration_key',
          targetId: key.id,
          summary: `Admin revoked integration API key "${key.label}"`,
          metadata: { keyId: key.id },
        });
      } catch { /* ignore audit errors */ }
      return res.json({ ok: true, key });
    } catch {
      logFiveKEvent('admin.integration_key_revoke_failed', { code: 'KEY_REVOKE_FAILED' });
      return res.status(500).json({ ok: false, error: 'KEY_REVOKE_FAILED' });
    }
  });

  router.delete('/admin/integration-keys/:id/remove', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const keyId = String(req.params.id || '');
    if (!KEY_ID_RE.test(keyId)) return res.status(400).json({ ok: false, error: 'INVALID_KEY_ID' });
    try {
      if (!isDbReady()) return res.status(503).json({ ok: false, error: 'DB_NOT_READY' });
      const key = await keys.remove(keyId);
      if (!key) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await audit.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'integration.key_remove',
          targetType: 'integration_key',
          targetId: key.id,
          summary: `Admin removed revoked integration API key "${key.label}"`,
          metadata: { keyId: key.id },
        });
      } catch { /* ignore audit errors */ }
      return res.json({ ok: true, key });
    } catch {
      logFiveKEvent('admin.integration_key_remove_failed', { code: 'KEY_REMOVE_FAILED' });
      return res.status(500).json({ ok: false, error: 'KEY_REMOVE_FAILED' });
    }
  });

  /* ---- Integration API (Bearer secret key) ---- */
  router.use('/integrations', integrationLimit);
  router.use('/integrations', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('Vary', 'Authorization');
    next();
  });
  router.use('/integrations', async (req, res, next) => {
    const token = bearerTokenFromRequest(req);
    if (!token || token.length > 200) {
      logFiveKEvent('integration.auth_failed', { code: 'UNAUTHORIZED' });
      return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
    }
    if (!isDbReady()) return res.status(503).json({ ok: false, error: 'DB_NOT_READY' });
    try {
      const keyHash = hashIntegrationKey(token);
      const doc = await keys.findActiveByHash(keyHash);
      if (!doc || !doc.active || !timingSafeEqualString(doc.keyHash, keyHash)) {
        logFiveKEvent('integration.auth_failed', { code: 'UNAUTHORIZED' });
        return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
      }
      req.integrationKey = { id: doc.keyId, label: doc.label };
      Promise.resolve(keys.touch(doc.keyId)).catch(() => {});
      return integrationKeyLimit(req, res, next);
    } catch {
      logFiveKEvent('integration.auth_error', { code: 'INTEGRATIONS_UNAVAILABLE' });
      return res.status(503).json({ ok: false, error: 'INTEGRATIONS_UNAVAILABLE' });
    }
  });

  async function collectPublished(courseSlug, { includeSimulated = false } = {}) {
    const rows = await events.listEventsLean(courseSlug || '');
    const realEvents = (Array.isArray(rows) ? rows : []).filter((ev) => ev && (includeSimulated || !ev.simulated) && isoDate(ev.date));
    const statusFilter = courseSlug ? { courseSlug } : {};
    const statusRows = await StatusModel.find(statusFilter).lean().catch(() => []);
    const statusMap = new Map();
    for (const row of statusRows || []) {
      const key = `${String(row.courseSlug || DEFAULT_COURSE_SLUG).toLowerCase()}:${String(row.eventDate || '').slice(0, 10)}`;
      statusMap.set(key, row);
    }
    return { realEvents, statusMap };
  }

  router.get('/integrations/events', async (req, res) => {
    const parsed = ListQuery.safeParse(req.query || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_QUERY' });
    const course = normalizeCourseQuery(parsed.data.courseSlug);
    if (!course.ok) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    if (course.slug && !resolveCourse(course.slug)) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    const range = validateDateRange(parsed.data);
    if (!range.ok) return res.status(400).json({ ok: false, error: range.code });
    const q = parsed.data;
    try {
      const { realEvents, statusMap } = await collectPublished(course.slug, { includeSimulated: q.includeSimulated === true });
      const allPublished = realEvents.map((ev) => {
        const cs = String(ev.courseSlug || DEFAULT_COURSE_SLUG).toLowerCase();
        const date = isoDate(ev.date);
        const statusRecord = statusMap.get(`${cs}:${date}`) || null;
        const courseInfo = resolveCourse(cs) || { slug: cs, name: ev.locationName || '5K La Vuelta Verde', distanceKm: Number(ev.distanceKm) || 5 };
        return { ev, date, statusRecord, courseInfo, item: buildPublishedEventItem(ev, { course: courseInfo, statusRecord }) };
      });
      const filteredEvents = allPublished
        .filter(({ item }) => !range.from || item.date >= range.from)
        .filter(({ item }) => !range.to || item.date <= range.to)
        .filter(({ item }) => !q.status || item.status === q.status)
        .sort((a, b) => String(b.item.date).localeCompare(String(a.item.date)) || Number(b.ev.editionNumber || 0) - Number(a.ev.editionNumber || 0));

      const totalEvents = filteredEvents.length;
      const eventsPage = q.scope === 'upcoming'
        ? []
        : filteredEvents.slice(q.offset, q.offset + q.limit).map(({ item }) => item);

      let upcoming = [];
      if (q.scope !== 'past' && q.upcomingLimit > 0) {
        const courses = course.slug ? [resolveCourse(course.slug)].filter(Boolean) : courseCatalog();
        const taken = new Set(realEvents.map((ev) => `${String(ev.courseSlug || DEFAULT_COURSE_SLUG).toLowerCase()}:${isoDate(ev.date)}`));
        const dates = upcomingSaturdays(new Date(), q.upcomingLimit);
        for (const c of courses) {
          for (const date of dates) {
            if (taken.has(`${c.slug}:${date}`)) continue;
            if (range.from && date < range.from) continue;
            if (range.to && date > range.to) continue;
            const statusRecord = statusMap.get(`${c.slug}:${date}`) || null;
            const item = buildScheduledEventItem({ course: c, date, statusRecord });
            if (q.status && item.status !== q.status) continue;
            upcoming.push(item);
          }
        }
        upcoming.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.courseSlug).localeCompare(String(b.courseSlug)));
      }

      const items = [...eventsPage, ...upcoming].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(a.externalId).localeCompare(String(b.externalId)));
      return res.json({
        ok: true,
        courseSlug: course.slug || null,
        counts: { events: totalEvents, eventsReturned: eventsPage.length, upcoming: upcoming.length, total: items.length },
        events: eventsPage,
        upcoming,
        items,
      });
    } catch {
      logFiveKEvent('integration.events_failed', { code: 'EVENTS_FAILED' });
      return res.status(500).json({ ok: false, error: 'EVENTS_FAILED' });
    }
  });

  async function buildEventDetail(ev, { statusRecord = null } = {}) {
    const cs = String(ev.courseSlug || DEFAULT_COURSE_SLUG).toLowerCase();
    const courseInfo = resolveCourse(cs) || { slug: cs, name: ev.locationName || '5K La Vuelta Verde', distanceKm: Number(ev.distanceKm) || 5 };
    const { state, message } = effectivePublicStatus(ev, statusRecord);
    const withStatus = { ...ev, publicStatus: state, publicStatusMessage: message };
    const detail = await eventDetailDto(withStatus);
    const summary = buildPublishedEventItem(withStatus, { course: courseInfo, statusRecord });
    const event = {
      ...detail,
      ...summary,
      date: summary.date,
      publicStatus: state,
      publicStatusMessage: message,
      status: state,
      statusMessage: message,
    };
    const results = Array.isArray(detail?.finishers) ? detail.finishers : [];
    return { event, results };
  }

  async function statusRecordForEvent(ev) {
    const cs = String(ev.courseSlug || DEFAULT_COURSE_SLUG).toLowerCase();
    const date = isoDate(ev.date);
    return StatusModel.findOne({ courseSlug: cs, eventDate: date }).lean().catch(() => null);
  }

  router.get('/integrations/events/:editionNumber', async (req, res) => {
    const editionNumber = Number(req.params.editionNumber);
    if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
    const course = normalizeCourseQuery(req.query?.courseSlug);
    if (!course.ok) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    try {
      const ev = await events.findPublishedByEditionNumberLean(editionNumber, course.slug || '');
      if (!ev || ev.simulated) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const statusRecord = await statusRecordForEvent(ev);
      const { event, results } = await buildEventDetail(ev, { statusRecord });
      return res.json({ ok: true, event, resultsCount: results.length, results });
    } catch {
      logFiveKEvent('integration.event_failed', { code: 'EVENT_FAILED' });
      return res.status(500).json({ ok: false, error: 'EVENT_FAILED' });
    }
  });

  router.get('/integrations/results', async (req, res) => {
    const parsed = ResultsQuery.safeParse(req.query || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_QUERY' });
    const course = normalizeCourseQuery(parsed.data.courseSlug);
    if (!course.ok) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    if (course.slug && !resolveCourse(course.slug)) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    const range = validateDateRange(parsed.data);
    if (!range.ok) return res.status(400).json({ ok: false, error: range.code });
    const q = parsed.data;
    try {
      const { realEvents, statusMap } = await collectPublished(course.slug);
      const filteredEvents = realEvents
        .map((ev) => {
          const cs = String(ev.courseSlug || DEFAULT_COURSE_SLUG).toLowerCase();
          const date = isoDate(ev.date);
          const statusRecord = statusMap.get(`${cs}:${date}`) || null;
          const { state } = effectivePublicStatus(ev, statusRecord);
          return { ev, date, cs, statusRecord, state };
        })
        .filter(({ date }) => !range.from || date >= range.from)
        .filter(({ date }) => !range.to || date <= range.to)
        .filter(({ state }) => !q.status || state === q.status)
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || Number(b.ev.editionNumber || 0) - Number(a.ev.editionNumber || 0));
      const total = filteredEvents.length;
      const page = filteredEvents.slice(q.offset, q.offset + q.limit);
      const items = [];
      for (const row of page) {
        const { event, results } = await buildEventDetail(row.ev, { statusRecord: row.statusRecord });
        items.push({ ...event, resultsCount: results.length, results });
      }
      return res.json({
        ok: true,
        courseSlug: course.slug || null,
        counts: { events: total, eventsReturned: items.length },
        items,
      });
    } catch {
      logFiveKEvent('integration.results_failed', { code: 'RESULTS_FAILED' });
      return res.status(500).json({ ok: false, error: 'RESULTS_FAILED' });
    }
  });

  return router;
}
