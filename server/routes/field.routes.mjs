import express from 'express';
import { EJSON } from 'bson';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { createSimpleRateLimit } from '../middleware/rate-limit.mjs';
import { createRateLimitStore } from '../middleware/rate-limit-store.mjs';
import { syncEventSchema, adminEventUpdateSchema, isValidCalendarDate } from '../schemas/sync.schemas.mjs';
import { createFieldAuthMiddleware } from '../middleware/field-auth.mjs';
import { syncEventDraft, assertUniqueFinishers, buildFinisherDocs, safeName } from '../services/sync.service.mjs';
import { recalcAllStats } from '../services/recalc.service.mjs';
import { milestone, volunteerMilestone } from '../services/stats.service.mjs';
import { eventsRepo } from '../repositories/events.repo.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';
import { auditRepo, communicationCategoryFor } from '../repositories/audit.repo.mjs';
import { logFiveKEvent } from '../services/log.service.mjs';
import { seedSimulatedRunners, seedSimulatedVolunteers, deleteSimulatedVolunteers, seedSimulatedCourse, deleteSimulatedCourses, isSimulatedCourse } from '../services/simulate.service.mjs';
import { simulatedCoursesRepo } from '../repositories/simulated-courses.repo.mjs';
import { newsRepo } from '../repositories/news.repo.mjs';
import { clubsRepo } from '../repositories/clubs.repo.mjs';
import { clubVerificationRequestsRepo } from '../repositories/club-verification-requests.repo.mjs';
import { clubCreateSchema, clubUpdateSchema, clubVerificationRequestCreateSchema, clubVerificationRequestEditSchema, clubVerificationRequestStatusSchema } from '../schemas/club.schemas.mjs';
import { messageTemplatesRepo } from '../repositories/message-templates.repo.mjs';
import { MESSAGE_TEMPLATE_DEFS, MESSAGE_TEMPLATE_DEFS_BY_KEY, resolveTemplate, renderResolvedTemplate, renderEmailFromTemplate, renderPushFromTemplate, isCommTemplateEnabled } from '../services/message-templates.service.mjs';
import { volunteerRosterRepo } from '../repositories/volunteer-roster.repo.mjs';
import { volunteerRepo } from '../repositories/volunteer.repo.mjs';
import { volunteerRequestsRepo } from '../repositories/volunteer-requests.repo.mjs';
import { attendanceRepo } from '../repositories/attendance.repo.mjs';
import { pushTokensRepo } from '../repositories/push-tokens.repo.mjs';
import { webPushSubsRepo } from '../repositories/web-push-subs.repo.mjs';
import { sendPush, sendWebPush, webPushConfigured } from '../services/push.service.mjs';
import { buildRosterDates } from '../services/volunteer-roster.service.mjs';
import { buildResultsReadyEmail, buildPendingApprovalEmail } from '../services/email.service.mjs';
import { sendEmail } from '../services/email-transport.mjs';
import { DEFAULT_VOLUNTEER_ROLE, formatVolunteerRoles } from '../../web/js/volunteer-roles.js';
import { FiveKVerdeEventStatus } from '../models/FiveKVerdeEventStatus.mjs';
import { FiveKVerdeEvent } from '../models/FiveKVerdeEvent.mjs';
import { FiveKVerdeUser } from '../models/FiveKVerdeUser.mjs';
import { FiveKVerdeNewsPost } from '../models/FiveKVerdeNewsPost.mjs';
import { loadCourses } from '../services/courses.service.mjs';
import { getFiveKDb } from '../db.mjs';
import { parseFiveKBackup, restoreFiveKBackup, summarizeFiveKBackup, RESTORE_CONFIRMATION_PHRASE } from '../services/backup.service.mjs';

const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});
const communicationHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  category: z.enum(['all', 'news', 'status', 'push', 'email']).optional().default('all'),
  before: z.string().trim().max(40).optional().default(''),
});
const auditPruneSchema = z.object({
  olderThanDays: z.coerce.number().int().min(1).max(3650).optional(),
});
const newsPostSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(20000).optional().default(''),
  kind: z.enum(['report', 'notice']).optional().default('notice'),
  editionNumber: z.number().int().min(1).optional().nullable(),
  courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
  published: z.boolean().optional().default(true),
  // Optional combined publish: create the news post and also notify. Only
  // honored on create (POST /admin/news); edits never resend.
  notifyPush: z.boolean().optional().default(false),
  notifyEmail: z.boolean().optional().default(false),
  audience: z.enum(['all', 'volunteers', 'date']).optional().default('all'),
  date: z.string().trim().refine(isValidCalendarDate, { message: 'INVALID_DATE' }).optional(),
});
const newsStatusSchema = z.object({
  state: z.enum(['normal', 'ongoing', 'warning', 'cancelled']),
  message: z.string().trim().max(500).optional().default(''),
  courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
  notify: z.boolean().optional().default(false),
});
const generateReportSchema = z.object({
  editionNumber: z.number().int().min(1),
  courseSlug: z.string().trim().min(1).max(80).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  body: z.string().trim().max(20000).optional(),
});
const eventStatusSchema = z.object({
  courseSlug: z.string().trim().min(1).max(80).optional(),
  state: z.enum(['normal', 'warning', 'cancelled']),
  message: z.string().trim().max(500).optional().default(''),
});
const eventStatusByDateSchema = z.object({
  courseSlug: z.string().trim().min(1).max(80).optional(),
  eventDate: z.string().trim().refine(isValidCalendarDate, { message: 'INVALID_DATE' }),
  editionNumber: z.number().int().min(1).optional().nullable(),
  state: z.enum(['normal', 'warning', 'cancelled']),
  message: z.string().trim().max(500).optional().default(''),
  notify: z.boolean().optional().default(false),
});
const rosterEntrySchema = z.object({
  courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
  date: z.string().trim().refine(isValidCalendarDate, { message: 'INVALID_DATE' }),
  role: z.string().trim().min(1).max(120).transform((v) => formatVolunteerRoles(v)),
  runnerId: z.string().trim().max(20).optional().default(''),
  name: z.string().trim().max(120).optional().default(''),
}).refine((v) => !!(v.runnerId || v.name), { message: 'runnerId or name required' });
const rosterIdSchema = z.string().trim().regex(/^[a-f0-9]{24}$/i);
const volunteerEntrySchema = z.object({
  courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
  runnerId: z.string().trim().max(20).optional().default(''),
  name: z.string().trim().max(120).optional().default(''),
  defaultRole: z.string().trim().min(1).max(120).optional().default(DEFAULT_VOLUNTEER_ROLE).transform((v) => formatVolunteerRoles(v)),
}).refine((v) => !!(v.runnerId || v.name), { message: 'runnerId or name required' });

async function findVolunteerDateConflict({ date, courseSlug, normalizedRunnerId = '', name = '', userId = null }) {
  const cleanId = String(normalizedRunnerId || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  const [rosterOther, attendanceHit, eventHit] = await Promise.all([
    cleanId
      ? volunteerRosterRepo.findOnDateOtherCourse(cleanId, date, courseSlug).catch(() => null)
      : (cleanName ? volunteerRosterRepo.findOnDateOtherCourseByName(cleanName, date, courseSlug).catch(() => null) : Promise.resolve(null)),
    cleanId ? attendanceRepo.findMineOnDate(cleanId, date).catch(() => null) : Promise.resolve(null),
    (cleanId || userId) ? eventsRepo.findRunnerOnDate({ normalizedRunnerId: cleanId, userId, date }).catch(() => null) : Promise.resolve(null),
  ]);
  if (rosterOther) {
    return { error: 'VOLUNTEER_OTHER_COURSE', date, courseSlug: rosterOther.courseSlug || '' };
  }
  if (attendanceHit || eventHit) {
    return { error: 'VOLUNTEER_IS_RUNNER', date, courseSlug: attendanceHit?.courseSlug || eventHit?.courseSlug || '' };
  }
  return null;
}

function clubPartKey(value) {
  return String(value || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function clubSlugify(value) {
  return clubPartKey(value).slice(0, 90) || 'club';
}

function maskEmail(email) {
  const e = String(email || '').trim();
  const at = e.indexOf('@');
  if (at <= 1) return e ? '***' : '';
  return `${e.slice(0, 1)}***${e.slice(at - 1)}`;
}

async function getDisabledPushSet() {
  const rows = await usersRepo.listPushDisabledRunnerIds().catch(() => []);
  return new Set((rows || []).map((r) => String(r.normalizedRunnerId || '').toLowerCase()).filter(Boolean));
}

async function deliverPush(tokenList, webSubs, { title, body, url = '/', type = 'event' }, env) {
  let sent = 0;
  let failed = 0;
  if (tokenList.length) {
    const result = await sendPush(tokenList, { title, body, data: { url, type } }, env);
    if (result?.invalidTokens?.length) await pushTokensRepo.deleteByTokens(result.invalidTokens).catch(() => {});
    sent += result?.sent ?? 0;
    failed += result?.failed ?? 0;
  }
  if (webSubs.length) {
    const wresult = await sendWebPush(webSubs, { title, body, url }, env);
    if (wresult?.invalidEndpoints?.length) await webPushSubsRepo.deleteByEndpoints(wresult.invalidEndpoints).catch(() => {});
    sent += wresult?.sent ?? 0;
    failed += wresult?.failed ?? 0;
  }
  return { sent, failed, devices: tokenList.length + webSubs.length, androidDevices: tokenList.length, webDevices: webSubs.length };
}

async function filterRunnerIdsByCommPref(ids, category) {
  const list = [...new Set((ids || []).map((id) => String(id || '').trim().toLowerCase()).filter(Boolean))];
  const cat = String(category || '').trim();
  if (!list.length || !['results','reminders','volunteer','news'].includes(cat)) return list;
  try {
    const users = await usersRepo.findByNormalizedRunnerIds(list, { normalizedRunnerId: 1, commPrefs: 1 });
    const byId = new Map((users || []).map((u) => [String(u.normalizedRunnerId || '').toLowerCase(), u]));
    return list.filter((id) => {
      const u = byId.get(id);
      if (!u) return true; // unknown -> don't block
      const pref = u?.commPrefs?.[cat];
      return pref !== false;
    });
  } catch {
    return list;
  }
}

async function sendPushToRunnerIds(ids, payload, env = process.env) {
  try {
    const disabled = await getDisabledPushSet();
    const category = String(payload?.category || '').trim();
    const base = [...new Set((ids || []).map((id) => String(id || '').trim().toLowerCase()).filter((id) => id && !disabled.has(id)))];
    const list = await filterRunnerIdsByCommPref(base, category);
    if (!list.length) return { sent: 0, failed: 0, devices: 0, androidDevices: 0, webDevices: 0, skippedByPref: Math.max(0, base.length - list.length) };
    const [tokens, subs] = await Promise.all([
      pushTokensRepo.listByRunnerIds(list).catch(() => []),
      webPushSubsRepo.listByRunnerIds(list).catch(() => []),
    ]);
    const tokenList = (tokens || []).filter((t) => t.token && !disabled.has(String(t.normalizedRunnerId || '').toLowerCase())).map((t) => t.token);
    const webSubs = (subs || []).filter((s) => s.endpoint && s.p256dh && s.auth && !disabled.has(String(s.normalizedRunnerId || '').toLowerCase()));
    const result = await deliverPush(tokenList, webSubs, payload, env);
    if (base.length !== list.length) result.skippedByPref = Math.max(0, base.length - list.length);
    if (payload?.fallbackEmail && Number(result?.sent || 0) === 0 && list.length) {
      try {
        const users = await usersRepo.findByNormalizedRunnerIds(list, { runnerId: 1, email: 1, firstName: 1, lastName: 1 }).catch(() => []);
        let fbSent = 0;
        const pairedKey = String(payload?.fallbackEmailKey || '').trim() || String(payload?.templateKey || '').replace(/_push$/, '_email');
        const pairedDef = pairedKey ? MESSAGE_TEMPLATE_DEFS_BY_KEY.get(pairedKey) : null;
        const pairedOverride = pairedDef ? await messageTemplatesRepo.getByKey(pairedDef.key).catch(() => null) : null;
        for (const u of (users || [])) {
          const to = String(u?.email || '').trim();
          if (!to) continue;
          const name = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || String(u.runnerId || '');
          let subject = String(payload.title || 'Aviso 5K La Vuelta Verde').slice(0, 200);
          let text = '';
          let html = '';
          if (pairedDef && pairedDef.channel === 'email') {
            const vars = { ...(payload.fallbackVars || {}), displayName: name || String(u.runnerId || ''), runnerId: String(u.runnerId || '') };
            const rendered = renderEmailFromTemplate(pairedDef, pairedOverride, vars);
            subject = rendered.subject || subject;
            text = rendered.text || rendered.body || '';
            html = rendered.html || '';
          }
          if (!text && !html) {
            const body = String(payload.body || '').trim();
            text = `${name ? `Hola ${name},\n\n` : ''}${body}\n\n5K La Vuelta Verde`;
            html = `<p>${name ? `Hola ${esc(name)},` : 'Hola,'}</p><p>${esc(body).replace(/\n/g,'<br>')}</p><p>5K La Vuelta Verde</p>`;
          }
          const r = await sendEmailMessage({ to, subject, text, html: html || undefined }).catch(() => null);
          if (r?.sent !== false) fbSent++;
        }
        if (fbSent) result.fallbackEmailSent = fbSent;
      } catch { /* ignore */ }
    }
    return result;
  } catch {
    return { sent: 0, failed: 0, devices: 0, androidDevices: 0, webDevices: 0 };
  }
}

async function sendPushToAll(payload, env = process.env) {
  try {
    const disabled = await getDisabledPushSet();
    const category = String(payload?.category || '').trim();
    const [tokens, subs] = await Promise.all([
      pushTokensRepo.listAll().catch(() => []),
      webPushSubsRepo.listAll().catch(() => []),
    ]);
    let tokenRows = (tokens || []).filter((t) => t.token && !disabled.has(String(t.normalizedRunnerId || '').toLowerCase()));
    let subRows = (subs || []).filter((s) => s.endpoint && s.p256dh && s.auth && !disabled.has(String(s.normalizedRunnerId || '').toLowerCase()));
    if (['results','reminders','volunteer','news'].includes(category)) {
      const ids = [...new Set([...tokenRows, ...subRows].map((r) => String(r.normalizedRunnerId || '').toLowerCase()).filter(Boolean))];
      const allowed = new Set(await filterRunnerIdsByCommPref(ids, category));
      tokenRows = tokenRows.filter((r) => allowed.has(String(r.normalizedRunnerId || '').toLowerCase()));
      subRows = subRows.filter((r) => allowed.has(String(r.normalizedRunnerId || '').toLowerCase()));
    }
    return await deliverPush(tokenRows.map((t) => t.token), subRows, payload, env);
  } catch {
    return { sent: 0, failed: 0, devices: 0, androidDevices: 0, webDevices: 0 };
  }
}

async function dateParticipantRunnerIds({ courseSlug, eventDate }) {
  const start = new Date(`${eventDate}T00:00:00.000Z`);
  const end = new Date(`${eventDate}T23:59:59.999Z`);
  const [intents, requests, roster, event] = await Promise.all([
    attendanceRepo.listByDate(courseSlug, eventDate).catch(() => []),
    volunteerRequestsRepo.listActiveByDate(courseSlug, eventDate).catch(() => []),
    volunteerRosterRepo.listByDate(courseSlug, eventDate).catch(() => []),
    FiveKVerdeEvent.findOne({ courseSlug, date: { $gte: start, $lte: end } }).lean().catch(() => null),
  ]);
  const ids = new Set();
  for (const row of [...(intents || []), ...(requests || []), ...(roster || [])]) {
    const id = String(row?.normalizedRunnerId || row?.runnerId || '').trim().toLowerCase();
    if (id) ids.add(id);
  }
  for (const f of (event?.finishers || [])) {
    const id = String(f?.runnerIdSnapshot || '').trim().toLowerCase();
    if (id && id !== 'unknown') ids.add(id);
  }
  for (const v of (event?.volunteers || [])) {
    const id = String(v?.runnerId || '').trim().toLowerCase();
    if (id) ids.add(id);
  }
  return [...ids];
}

async function notifyDateStatusPush({ courseSlug, eventDate, state, message = '', deps = {} } = {}) {
  const env = deps.env || process.env;
  try {
    const ids = await dateParticipantRunnerIds({ courseSlug, eventDate });
    if (!ids.length) return { sent: 0, failed: 0, devices: 0, androidDevices: 0, webDevices: 0 };
    const [yyyy, mm, dd] = String(eventDate).split('-');
    const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : eventDate;
    const extra = String(message || '').trim();
    const stateLabel = state === 'warning' ? 'aviso' : (state === 'normal' ? 'estado normal' : 'cancelada');
    const defaultMessage = state === 'warning'
      ? `La quedada del ${dateLabel} tiene un aviso. Revisa la información antes de asistir.`
      : state === 'normal'
        ? `La quedada del ${dateLabel} vuelve a su estado normal.`
        : `La quedada del ${dateLabel} está cancelada.`;
    const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('event.date_status_push');
    const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
    if (def && !isCommTemplateEnabled(def, override)) return { sent: 0, failed: 0, devices: 0, androidDevices: 0, webDevices: 0, skipped: 'disabled' };
    const rendered = def
      ? renderPushFromTemplate(def, override, { dateLabel, state: String(state || ''), stateLabel, message: extra || defaultMessage })
      : { title: state === 'warning' ? `Aviso en la quedada del ${dateLabel}` : (state === 'normal' ? `Quedada del ${dateLabel}: estado normal` : `Quedada del ${dateLabel} cancelada`), body: (extra || defaultMessage).slice(0, 500) };
    return await sendPushToRunnerIds(ids, { title: rendered.title, body: rendered.body.slice(0, 500), url: '/', type: 'event_status' }, env);
  } catch {
    return { sent: 0, failed: 0, devices: 0, androidDevices: 0, webDevices: 0 };
  }
}

async function isValidCourseSlug(value) {
  const slug = String(value || '').trim().toLowerCase();
  if (!slug) return false;
  const courses = loadCourses();
  if (!courses.length) return true;
  if (courses.some((c) => String(c.slug || '').toLowerCase() === slug)) return true;
  return isSimulatedCourse(slug);
}

export function createFieldRoutes(deps = {}) {
  const router = express.Router();
  // Field, admin and audit responses are private; disable browser/proxy caching.
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const env = deps.env || process.env;
  const { requireAnyUser, requireFieldAuth, requireAdminFieldAuth, requireRaceDirectorFieldAuth } = createFieldAuthMiddleware(env);
  const rateStore = createRateLimitStore(env);
  const onRateLimited = () => logFiveKEvent('rate_limit.blocked', { code: 'RATE_LIMITED' });
  const syncLimit = createSimpleRateLimit({ windowMs: 60_000, max: 30, keyPrefix: '5kv-sync', store: rateStore, onLimited: onRateLimited });
  const adminLimit = createSimpleRateLimit({ windowMs: 60_000, max: 60, keyPrefix: '5kv-admin-write', store: rateStore, onLimited: onRateLimited });
  const adminReadLimit = createSimpleRateLimit({ windowMs: 60_000, max: 240, keyPrefix: '5kv-admin-read', store: rateStore, onLimited: onRateLimited });
  const adminRestoreLimit = createSimpleRateLimit({ windowMs: 15 * 60_000, max: 5, keyPrefix: '5kv-admin-restore', store: rateStore, onLimited: onRateLimited });
  const selfLimit = createSimpleRateLimit({ windowMs: 60_000, max: 120, keyPrefix: '5kv-self', store: rateStore, onLimited: onRateLimited });

  router.get('/field/runners', requireFieldAuth, async (_req, res) => {
    try {
      const users = await usersRepo.listFieldRunners();
      const runners = users.map((u) => {
        const full = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
        return { runnerId: u.runnerId, displayName: (u.showFullName && full) ? full : `@${u.runnerId}`, simulated: !!u.simulated };
      });
      res.json({ ok: true, runners });
    } catch {
      logFiveKEvent('field.runners_failed', { code: 'RUNNERS_FAILED' });
      res.status(500).json({ ok: false, error: 'RUNNERS_FAILED' });
    }
  });

  const sendEmailMessage = (msg) => (deps.emailService && typeof deps.emailService.send === 'function'
    ? deps.emailService.send(msg)
    : sendEmail(msg, env));

  async function listEventEmailRecipients(event) {
    const finishers = Array.isArray(event?.finishers) ? event.finishers : [];
    const volunteers = Array.isArray(event?.volunteers) ? event.volunteers : [];
    const userIds = [...new Set(finishers.map((f) => f && f.user).filter(Boolean).map((id) => String(id)))];
    const volunteerRunnerIds = [...new Set(volunteers
      .map((v) => String(v?.runnerId || v?.runnerIdSnapshot || '').trim().toLowerCase())
      .filter((id) => id && id !== 'unknown'))];
    if (!userIds.length && !volunteerRunnerIds.length) return [];
    const [users, volUsers] = await Promise.all([
      userIds.length ? usersRepo.findByIdsWithEmail(userIds).catch(() => []) : [],
      volunteerRunnerIds.length
        ? usersRepo.findByNormalizedRunnerIds(volunteerRunnerIds, { runnerId: 1, firstName: 1, lastName: 1, showFullName: 1, email: 1 }).catch(() => [])
        : [],
    ]);
    const byId = new Map();
    for (const u of [...(users || []), ...(volUsers || [])]) {
      const id = String(u?.runnerId || '').trim().toLowerCase();
      if (id && u.email && !byId.has(id)) byId.set(id, u);
    }
    return [...byId.values()];
  }

  async function notifyFinishersResultsReady(event, payload) {
    if (!event || event.simulated || payload?.simulated) return { sent: 0 };
    const recipients = await listEventEmailRecipients(event);
    if (!recipients.length) return { sent: 0 };
    const base = String(env.APP_BASE_URL || env.BASE_URL || '').replace(/\/+$/, '');
    const date = new Date(event.date).toISOString().slice(0, 10);
    const resultsUrl = base ? `${base}/results/${date}/` : `/results/${date}/`;
    const volunteerUrl = base ? `${base}/volunteer` : '/volunteer';
    const finishers = Array.isArray(event?.finishers) ? event.finishers : [];
    const finisherByRunner = new Map();
    for (const f of finishers) {
      const rid = String(f?.runnerIdSnapshot || '').trim().toLowerCase();
      if (rid && rid !== 'unknown' && !finisherByRunner.has(rid)) finisherByRunner.set(rid, f);
    }
    const volunteerRunnerIds = new Set((Array.isArray(event?.volunteers) ? event.volunteers : [])
      .map((v) => String(v?.runnerId || v?.runnerIdSnapshot || '').trim().toLowerCase())
      .filter((id) => id && id !== 'unknown'));
    const totalFinishers = finishers.filter((f) => !f?.isUnknown).length || finishers.length;
    const courseName = String(event?.locationName || '5K La Vuelta Verde').trim() || '5K La Vuelta Verde';
    const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('event.results_ready_email');
    const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
    const customSubject = String(payload?.subject || '').trim();
    const customText = String(payload?.text || '').trim();
    let sent = 0;
    await Promise.allSettled(recipients.map(async (u) => {
      const rid = String(u?.runnerId || '').trim().toLowerCase();
      const fin = finisherByRunner.get(rid) || null;
      const isVolunteerOnly = !fin && volunteerRunnerIds.has(rid);
      const vars = {
        runnerId: u.runnerId || '',
        displayName: safeName(u),
        editionNumber: event.editionNumber,
        date,
        resultsUrl,
      };
      let msg;
      if (customSubject || customText) {
        msg = buildResultsReadyEmail({ ...vars, subject: customSubject, text: customText, courseName, volunteerUrl });
      } else {
        // Personalized email per recipient; keep template subject override when customized.
        const tpl = def ? renderEmailFromTemplate(def, override, vars) : null;
        const subject = (tpl?.subject && override && (override.subject || override.title)) ? tpl.subject : '';
        msg = buildResultsReadyEmail({
          ...vars,
          subject,
          courseName,
          volunteerUrl,
          isFinisher: !!fin,
          isVolunteerOnly,
          position: fin?.position ?? null,
          totalFinishers,
          timeSeconds: fin?.timeSeconds ?? null,
          genderSnapshot: fin?.genderSnapshot || '',
          genderPosition: fin?.genderPosition ?? null,
          genderTotal: fin?.genderTotal ?? null,
          ageGroupSnapshot: fin?.ageGroupSnapshot || '',
          ageGrade: fin?.ageGrade ?? null,
          isPB: !!fin?.isPB,
          isFirstTimer: !!fin?.isFirstTimer,
          userCurrentPBSeconds: fin?.userCurrentPBSeconds ?? null,
          userTotalRunsAtEvent: fin?.userTotalRunsAtEvent ?? 0,
        });
      }
      const result = await sendEmailMessage({ to: u.email, subject: msg.subject, html: msg.html, text: msg.text });
      if (result?.sent !== false) sent += 1;
    }));
    return { sent };
  }

  async function notifyApproversPendingEvent(event, actor = {}) {
    try {
      const approvers = await usersRepo.listApprovers().catch(() => []);
      const actorId = String(actor?.runnerId || '').trim().toLowerCase();
      const recipients = (approvers || []).filter((u) => {
        const id = String(u.normalizedRunnerId || u.runnerId || '').trim().toLowerCase();
        return id && id !== actorId;
      });
      if (!recipients.length) return { emails: 0, push: null };
      const editionNumber = Number(event?.editionNumber) || 0;
      const date = event?.date ? new Date(event.date).toISOString().slice(0, 10) : '';
      const [yyyy, mm, dd] = date.split('-');
      const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : date;
      const submitterUser = actorId
        ? await usersRepo.findByNormalizedRunnerId(actorId, { runnerId: 1, firstName: 1, lastName: 1, showFullName: 1 }).catch(() => null)
        : null;
      const submitterName = submitterUser ? safeName(submitterUser) : (actor?.runnerId || 'Voluntario');
      const base = String(env.APP_BASE_URL || '').trim().replace(/\/+$/, '');
      const adminUrl = base ? `${base}/admin` : '/admin';
      const pendingEmailDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('event.pending_approval_email');
      const pendingEmailOverride = pendingEmailDef ? await messageTemplatesRepo.getByKey(pendingEmailDef.key).catch(() => null) : null;
      const pendingEmailEnabled = !pendingEmailDef || isCommTemplateEnabled(pendingEmailDef, pendingEmailOverride);
      const email = pendingEmailDef
        ? renderEmailFromTemplate(pendingEmailDef, pendingEmailOverride, {
            editionNumber, date: dateLabel, locationName: event?.locationName || '', submitterName,
            submitterRunnerId: actor?.runnerId || '',
            finishersCount: Array.isArray(event?.finishers) ? event.finishers.length : 0,
            volunteersCount: Number(event?.volunteersCount) || 0,
            adminUrl,
          })
        : buildPendingApprovalEmail({
            editionNumber, date: dateLabel, locationName: event?.locationName || '', submitterName,
            submitterRunnerId: actor?.runnerId || '',
            finishersCount: Array.isArray(event?.finishers) ? event.finishers.length : 0,
            volunteersCount: Number(event?.volunteersCount) || 0,
            adminUrl,
          });
      let emails = 0;
      if (pendingEmailEnabled) {
        await Promise.allSettled(recipients.filter((u) => u.email).map(async (u) => {
          const result = await sendEmailMessage({ to: u.email, ...email });
          if (result?.sent !== false) emails += 1;
        }));
      }
      const ids = recipients.map((u) => String(u.normalizedRunnerId || u.runnerId || '').trim().toLowerCase()).filter(Boolean);
      const pendingPushDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('event.pending_approval_push');
      const pendingPushOverride = pendingPushDef ? await messageTemplatesRepo.getByKey(pendingPushDef.key).catch(() => null) : null;
      const pendingPushEnabled = !pendingPushDef || isCommTemplateEnabled(pendingPushDef, pendingPushOverride);
      const pendingPushMsg = pendingPushDef
        ? renderPushFromTemplate(pendingPushDef, pendingPushOverride, { editionNumber, dateLabel, dateLabelSuffix: dateLabel ? ` del ${dateLabel}` : '', submitterName })
        : { title: `Quedada pendiente de aprobación (#${editionNumber})`, body: `${submitterName} ha enviado la quedada${dateLabel ? ` del ${dateLabel}` : ''}. Revísala y apruébala.` };
      const push = (ids.length && pendingPushEnabled)
        ? await sendPushToRunnerIds(ids, { ...pendingPushMsg, url: '/admin', type: 'pending_approval' }, env)
        : null;
      const actorType = actor?.scope === 'admin' ? 'admin' : (actorId ? 'volunteer' : 'system');
      try {
        if (recipients.length) {
          await auditRepo.createLog({
            actorType,
            actorRunnerId: actor?.runnerId || '',
            action: 'admin.notify_email',
            targetType: 'event',
            targetId: String(editionNumber),
            summary: `Email (aprobación pendiente): ${emails}/${recipients.length} enviado(s) · quedada #${editionNumber}`.slice(0, 200),
            metadata: { automatic: true, context: 'pending_approval', courseSlug: event?.courseSlug || '', editionNumber, sent: emails, recipients: recipients.length, audience: 'approvers', eventDate: date },
          });
        }
      } catch { /* ignore audit errors */ }
      try {
        if (push) {
          await auditRepo.createLog({
            actorType,
            actorRunnerId: actor?.runnerId || '',
            action: 'admin.notify_push',
            targetType: 'event',
            targetId: String(editionNumber),
            summary: `Push (aprobación pendiente): ${push.sent ?? 0} de ${push.devices ?? 0} dispositivo(s) enviados · quedada #${editionNumber}`.slice(0, 200),
            metadata: { automatic: true, context: 'pending_approval', courseSlug: event?.courseSlug || '', editionNumber, sent: push.sent ?? 0, failed: push.failed ?? 0, devices: push.devices ?? 0, androidDevices: push.androidDevices ?? 0, webDevices: push.webDevices ?? 0, audience: 'approvers', eventDate: date },
          });
        }
      } catch { /* ignore audit errors */ }
      return { emails, push };
    } catch {
      return { emails: 0, push: null };
    }
  }

  router.post('/field/events/sync', requireFieldAuth, syncLimit, async (req, res) => {
    const parsed = syncEventSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY', issues: parsed.error.issues?.slice(0, 20) });
    if (parsed.data.courseSlug && !(await isValidCourseSlug(parsed.data.courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    try {
      const result = await syncEventDraft(parsed.data, req.fivekField || {});
      logFiveKEvent('field.sync_ok', {
        editionNumber: result.event.editionNumber,
        idempotent: !!result.idempotent,
        pendingReview: !!result.pendingReview,
        finishers: Array.isArray(parsed.data.finishers) ? parsed.data.finishers.length : 0,
      });
      if (result.pendingReview && !result.idempotent && !result.corrected && !result.event?.simulated && String(req.fivekField?.scope || '') !== 'admin') {
        notifyApproversPendingEvent(result.event, req.fivekField || {}).then((r) => {
          if (r?.emails || r?.push?.sent) {
            logFiveKEvent('field.pending_approval_notified', { editionNumber: result.event.editionNumber, emails: r?.emails || 0, pushSent: r?.push?.sent || 0 });
          }
        }).catch(() => {
          logFiveKEvent('field.pending_approval_notify_failed', { editionNumber: result.event.editionNumber });
        });
      }
      if (!result.idempotent && !result.corrected && !result.pendingReview) {
        notifyFinishersResultsReady(result.event, parsed.data).then(async (r) => {
          if (r?.sent) {
            logFiveKEvent('field.results_email_sent', { editionNumber: result.event.editionNumber, sent: r.sent });
            try {
              await auditRepo.createLog({
                actorType: req.fivekField?.scope === 'admin' ? 'admin' : (req.fivekField?.runnerId ? 'volunteer' : 'system'),
                actorRunnerId: req.fivekField?.runnerId || '',
                action: 'admin.notify_email',
                targetType: 'event',
                targetId: String(result.event.editionNumber),
                summary: `Emails de resultados (automático): ${r.sent} enviado(s) · quedada #${result.event.editionNumber}`.slice(0, 200),
                metadata: { automatic: true, context: 'results_ready', courseSlug: result.event.courseSlug || parsed.data.courseSlug || '', editionNumber: result.event.editionNumber, sent: r.sent, audience: 'event' },
              });
            } catch { /* ignore audit errors */ }
          }
        }).catch(() => {
          logFiveKEvent('field.results_email_failed', { code: 'RESULTS_EMAIL_FAILED', editionNumber: result.event.editionNumber });
        });
      }
      return res.status(result.idempotent || result.corrected ? 200 : 201).json({
        ok: true,
        idempotent: result.idempotent,
        corrected: !!result.corrected,
        pendingReview: !!result.pendingReview,
        event: { editionNumber: result.event.editionNumber, date: result.event.date, status: result.event.status || (result.pendingReview ? 'pending_review' : 'published') },
      });
    } catch (err) {
      const code = String(err?.code || err?.message || 'SYNC_FAILED');
      const safeCode = ['EDITION_CONFLICT', 'DRAFT_CONFLICT', 'DUPLICATE_POSITION', 'DUPLICATE_RUNNER', 'SAME_DAY_CONFLICT'].includes(code) ? code : 'SYNC_FAILED';
      logFiveKEvent('field.sync_failed', { code: safeCode });
      const status = ['EDITION_CONFLICT', 'DRAFT_CONFLICT', 'DUPLICATE_POSITION', 'DUPLICATE_RUNNER', 'SAME_DAY_CONFLICT'].includes(code) ? 409 : 500;
      const payload = { ok: false, error: code };
      if (code === 'SAME_DAY_CONFLICT' && err?.editionNumber) payload.editionNumber = err.editionNumber;
      return res.status(status).json(payload);
    }
  });

  router.post('/admin/recalc-stats', requireAdminFieldAuth, adminLimit, async (_req, res) => {
    try {
      const stats = await recalcAllStats();
      logFiveKEvent('admin.recalc_ok', { events: stats.events, users: stats.users });
      return res.json({ ok: true, recalc: stats });
    } catch {
      return res.status(500).json({ ok: false, error: 'RECALC_FAILED' });
    }
  });

  router.post('/admin/simulate-runners', requireAdminFieldAuth, adminLimit, async (_req, res) => {
    try {
      const result = await seedSimulatedRunners();
      return res.json({ ok: true, runners: result.runners });
    } catch (err) {
      if (err?.code === 'SIM_ID_CONFLICT') return res.status(409).json({ ok: false, error: 'SIM_ID_CONFLICT' });
      logFiveKEvent('admin.simulate_runners_failed', { code: 'SIMULATE_RUNNERS_FAILED' });
      return res.status(500).json({ ok: false, error: 'SIMULATE_RUNNERS_FAILED' });
    }
  });

  router.get('/admin/simulated/counts', requireAdminFieldAuth, adminReadLimit, async (_req, res) => {
    try {
      const [users, volunteerUsers, volunteers, roster, courses] = await Promise.all([
        usersRepo.countSimulatedUsers().catch(() => 0),
        usersRepo.countSimulatedVolunteerUsers().catch(() => 0),
        volunteerRepo.countSimulated().catch(() => 0),
        volunteerRosterRepo.countSimulated().catch(() => 0),
        simulatedCoursesRepo.list().catch(() => []),
      ]);
      let events = 0;
      for (const course of courses || []) {
        events += Number(await eventsRepo.countSimulatedByCourse(course.slug).catch(() => 0)) || 0;
      }
      return res.json({
        ok: true,
        counts: {
          users: Number(users) || 0,
          volunteerUsers: Number(volunteerUsers) || 0,
          volunteers: Number(volunteers) || 0,
          roster: Number(roster) || 0,
          courses: Array.isArray(courses) ? courses.length : 0,
          events,
        },
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'SIMULATED_COUNTS_FAILED' });
    }
  });

  router.get('/admin/stats', requireAdminFieldAuth, adminReadLimit, async (_req, res) => {
    try {
      const realUsersFilter = { simulated: { $ne: true } };
      const [
        realCourses, simCourseDocs, clubs,
        usersTotal, usersSimulated, usersProfileFilled,
        usersWithClub, usersNoClub,
        usersWithEmail, usersEmailVerified, usersWithGoogle,
        usersWithGender, usersWithBirthYear, usersNew30Days,
        usersAdmins, usersRaceDirectors, usersVolunteers,
        newsTotal, newsPublished,
        eventAgg, eventStatusRows,
        rosterCount, attendanceCount, pushTokenCount, webPushSubCount, auditLogCount,
        clubMemberAgg,
      ] = await Promise.all([
        Promise.resolve(loadCourses().map((c) => ({ slug: c.slug, name: c.name, simulated: false }))),
        simulatedCoursesRepo.list().catch(() => []),
        clubsRepo.list(true).catch(() => []),
        FiveKVerdeUser.countDocuments({}).catch(() => 0),
        FiveKVerdeUser.countDocuments({ simulated: true }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, firstName: { $nin: [null, ''] }, lastName: { $nin: [null, ''] } }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, club: { $nin: [null, ''] } }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, $or: [{ club: { $exists: false } }, { club: null }, { club: '' }] }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, email: { $nin: [null, ''] } }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, emailVerified: true }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, googleSub: { $nin: [null, ''] } }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, gender: { $in: ['Male', 'Female', 'Other'] } }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, birthYear: { $type: 'number' } }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, isAdmin: true }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, isRaceDirector: true }).catch(() => 0),
        FiveKVerdeUser.countDocuments({ ...realUsersFilter, isVolunteer: true }).catch(() => 0),
        FiveKVerdeNewsPost.countDocuments({}).catch(() => 0),
        FiveKVerdeNewsPost.countDocuments({ published: true }).catch(() => 0),
        FiveKVerdeEvent.aggregate([
          { $group: { _id: { courseSlug: '$courseSlug', status: '$status', simulated: '$simulated' }, count: { $sum: 1 } } },
        ]).catch(() => []),
        FiveKVerdeEventStatus.find({}).sort({ eventDate: -1 }).limit(200).lean().catch(() => []),
        volunteerRosterRepo.countAll?.().catch?.(() => 0) ?? volunteerRosterRepo.count?.().catch?.(() => 0) ?? Promise.resolve(0),
        attendanceRepo.countAll?.().catch?.(() => 0) ?? attendanceRepo.count?.().catch?.(() => 0) ?? Promise.resolve(0),
        pushTokensRepo.countAll?.().catch?.(() => 0) ?? pushTokensRepo.count?.().catch?.(() => 0) ?? Promise.resolve(0),
        webPushSubsRepo.countAll?.().catch?.(() => 0) ?? webPushSubsRepo.count?.().catch?.(() => 0) ?? Promise.resolve(0),
        auditRepo.countAll?.().catch?.(() => 0) ?? auditRepo.count?.().catch?.(() => 0) ?? Promise.resolve(0),
        FiveKVerdeUser.aggregate([
          { $match: { ...realUsersFilter, club: { $nin: [null, ''] } } },
          { $group: { _id: { $toLower: '$club' }, count: { $sum: 1 }, name: { $first: '$club' } } },
          { $sort: { count: -1 } },
          { $limit: 20 },
        ]).catch(() => []),
      ]);

      const allCourses = [
        ...realCourses,
        ...(Array.isArray(simCourseDocs) ? simCourseDocs : []).map((c) => ({ slug: c.slug, name: c.name, simulated: true })),
      ];
      const activeClubs = (Array.isArray(clubs) ? clubs : []).filter((c) => c && c.active !== false);
      const activeClubNames = new Set(activeClubs.map((c) => String(c.name || '').trim().toLowerCase()).filter(Boolean));

      const usersWithClubRows = await FiveKVerdeUser.find({ ...realUsersFilter, club: { $nin: [null, ''] } }).select('club').lean().catch(() => []);
      let usersWithVerifiedClub = 0;
      let usersWithUnverifiedClub = 0;
      for (const row of usersWithClubRows || []) {
        const name = String(row.club || '').trim().toLowerCase();
        if (name && activeClubNames.has(name)) usersWithVerifiedClub += 1;
        else if (name) usersWithUnverifiedClub += 1;
      }

      const eventsByCourse = {};
      for (const c of allCourses) eventsByCourse[c.slug] = { total: 0, published: 0, pending: 0, simulated: 0 };
      for (const row of Array.isArray(eventAgg) ? eventAgg : []) {
        const slug = String(row?._id?.courseSlug || '').trim();
        if (!slug) continue;
        if (!eventsByCourse[slug]) eventsByCourse[slug] = { total: 0, published: 0, pending: 0, simulated: 0 };
        const count = Number(row.count) || 0;
        const status = String(row?._id?.status || '');
        const simulated = row?._id?.simulated === true;
        eventsByCourse[slug].total += count;
        if (simulated) eventsByCourse[slug].simulated += count;
        if (status === 'published' || status === 'approved') eventsByCourse[slug].published += count;
        if (status === 'pending_approval' || status === 'submitted') eventsByCourse[slug].pending += count;
      }

      const courseStatusMap = new Map();
      for (const row of Array.isArray(eventStatusRows) ? eventStatusRows : []) {
        const slug = String(row.courseSlug || 'ciudad-real-playa-park');
        if (!courseStatusMap.has(slug)) courseStatusMap.set(slug, row);
      }
      const today = new Date().toISOString().slice(0, 10);
      const upcomingByCourse = new Map();
      for (const row of Array.isArray(eventStatusRows) ? eventStatusRows : []) {
        const slug = String(row.courseSlug || 'ciudad-real-playa-park');
        const d = String(row.eventDate || '');
        if (d >= today && !upcomingByCourse.has(slug)) upcomingByCourse.set(slug, row);
      }

      const courseRows = allCourses.map((c) => {
        const st = courseStatusMap.get(c.slug);
        const up = upcomingByCourse.get(c.slug);
        return {
          slug: c.slug,
          name: c.name,
          simulated: !!c.simulated,
          events: eventsByCourse[c.slug] || { total: 0, published: 0, pending: 0, simulated: 0 },
          latestStatus: st ? { state: st.state || 'normal', message: st.message || '', eventDate: st.eventDate || '', editionNumber: st.editionNumber ?? null, updatedAt: st.updatedAt || st.createdAt || null } : null,
          nextEvent: up ? { state: up.state || 'normal', message: up.message || '', eventDate: up.eventDate || '', editionNumber: up.editionNumber ?? null } : null,
        };
      });

      const recentEventStatuses = (Array.isArray(eventStatusRows) ? eventStatusRows : []).slice(0, 25).map((r) => ({
        courseSlug: String(r.courseSlug || 'ciudad-real-playa-park'),
        eventDate: r.eventDate || '',
        editionNumber: r.editionNumber ?? null,
        state: r.state || 'normal',
        message: r.message || '',
        updatedAt: r.updatedAt || r.createdAt || null,
      }));

      const clubNameByLower = new Map((Array.isArray(clubs) ? clubs : []).map((c) => [String(c.name || '').trim().toLowerCase(), c]));
      const topClubs = (Array.isArray(clubMemberAgg) ? clubMemberAgg : []).map((r) => {
        const key = String(r?._id || '').trim().toLowerCase();
        const club = clubNameByLower.get(key);
        return {
          name: club?.name || r?.name || key,
          slug: club?.slug || '',
          members: Number(r?.count) || 0,
          active: club ? club.active !== false : false,
          verified: !!club,
        };
      });

      return res.json({
        ok: true,
        generatedAt: new Date().toISOString(),
        users: {
          total: Number(usersTotal) || 0,
          simulated: Number(usersSimulated) || 0,
          real: Math.max(0, (Number(usersTotal) || 0) - (Number(usersSimulated) || 0)),
          profileFilled: Number(usersProfileFilled) || 0,
          withEmail: Number(usersWithEmail) || 0,
          emailVerified: Number(usersEmailVerified) || 0,
          withGoogle: Number(usersWithGoogle) || 0,
          withGender: Number(usersWithGender) || 0,
          withBirthYear: Number(usersWithBirthYear) || 0,
          newLast30Days: Number(usersNew30Days) || 0,
          withClub: Number(usersWithClub) || 0,
          withoutClub: Number(usersNoClub) || 0,
          withVerifiedClub: usersWithVerifiedClub,
          withUnverifiedClub: usersWithUnverifiedClub,
          admins: Number(usersAdmins) || 0,
          raceDirectors: Number(usersRaceDirectors) || 0,
          volunteers: Number(usersVolunteers) || 0,
        },
        clubs: {
          total: Array.isArray(clubs) ? clubs.length : 0,
          active: activeClubs.length,
          top: topClubs,
        },
        courses: {
          total: allCourses.length,
          real: realCourses.length,
          simulated: allCourses.length - realCourses.length,
          items: courseRows,
        },
        news: {
          total: Number(newsTotal) || 0,
          published: Number(newsPublished) || 0,
        },
        events: {
          total: courseRows.reduce((s, c) => s + (c.events.total || 0), 0),
          published: courseRows.reduce((s, c) => s + (c.events.published || 0), 0),
          pending: courseRows.reduce((s, c) => s + (c.events.pending || 0), 0),
          simulated: courseRows.reduce((s, c) => s + (c.events.simulated || 0), 0),
        },
        engagement: {
          rosterEntries: Number(rosterCount) || 0,
          attendanceIntents: Number(attendanceCount) || 0,
          pushTokens: Number(pushTokenCount) || 0,
          webPushSubs: Number(webPushSubCount) || 0,
          auditLogs: Number(auditLogCount) || 0,
        },
        recentEventStatuses,
      });
    } catch (err) {
      console.warn('[5k-verde] admin stats failed:', err?.message || err);
      return res.status(500).json({ ok: false, error: 'STATS_FAILED' });
    }
  });

  // Admin-only list of real and simulated courses (used by field/admin dropdowns).
  router.get('/admin/courses', requireAdminFieldAuth, adminReadLimit, async (_req, res) => {
    try {
      const real = loadCourses().map((c) => ({ slug: c.slug, name: c.name, locationName: c.locationName, distanceKm: c.distanceKm, simulated: false }));
      const simDocs = await simulatedCoursesRepo.list().catch(() => []);
      const simulated = (simDocs || []).map((c) => ({ slug: c.slug, name: c.name, locationName: c.name, distanceKm: c.distanceKm || 5, simulated: true }));
      return res.json({ ok: true, courses: [...real, ...simulated] });
    } catch {
      return res.status(500).json({ ok: false, error: 'COURSES_FAILED' });
    }
  });

  const simulateVolunteersSchema = z.object({
    courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
  });
  router.post('/admin/simulate-volunteers', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsed = simulateVolunteersSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const courseSlug = parsed.data.courseSlug.trim().toLowerCase();
    if (!(await isValidCourseSlug(courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    try {
      const result = await seedSimulatedVolunteers({ courseSlug });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'volunteers.simulate',
          targetType: 'volunteers',
          targetId: courseSlug,
          summary: `Admin created simulated volunteers for ${courseSlug}`,
          metadata: { courseSlug, volunteers: result.volunteers, rosterDate: result.date, simulated: true },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, ...result });
    } catch (err) {
      if (err?.code === 'SIM_ID_CONFLICT') return res.status(409).json({ ok: false, error: 'SIM_ID_CONFLICT' });
      logFiveKEvent('admin.simulate_volunteers_failed', { code: 'SIMULATE_VOLUNTEERS_FAILED' });
      return res.status(500).json({ ok: false, error: 'SIMULATE_VOLUNTEERS_FAILED' });
    }
  });

  router.delete('/admin/simulated-volunteers', requireAdminFieldAuth, adminLimit, async (req, res) => {
    try {
      const deleted = await deleteSimulatedVolunteers();
      const stats = await recalcAllStats();
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'volunteers.delete_simulated',
          targetType: 'volunteers',
          targetId: 'simulated',
          summary: `Admin deleted simulated volunteers (${deleted.volunteers ?? deleted.users} users, ${deleted.roster} roster entries)`,
          metadata: { ...deleted, simulated: true },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, deleted, recalc: stats });
    } catch {
      logFiveKEvent('field.admin_delete_simulated_volunteers_failed', { code: 'ADMIN_DELETE_SIMULATED_VOLUNTEERS_FAILED' });
      return res.status(500).json({ ok: false, error: 'ADMIN_DELETE_SIMULATED_VOLUNTEERS_FAILED' });
    }
  });

  const simulateCourseSchema = z.object({
    name: z.string().trim().max(120).optional().default(''),
    distanceKm: z.coerce.number().min(1).max(100).optional().default(5),
  });
  router.post('/admin/simulate-course', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsed = simulateCourseSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const course = await seedSimulatedCourse({ name: parsed.data.name, distanceKm: parsed.data.distanceKm, createdByRunnerId: req.fivekField?.runnerId || '' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'courses.simulate',
          targetType: 'course',
          targetId: course.slug,
          summary: `Admin created simulated course ${course.name} (${course.slug})`,
          metadata: { slug: course.slug, name: course.name, simulated: true },
        });
      } catch { /* ignore */ }
      return res.status(201).json({ ok: true, course });
    } catch {
      logFiveKEvent('admin.simulate_course_failed', { code: 'SIMULATE_COURSE_FAILED' });
      return res.status(500).json({ ok: false, error: 'SIMULATE_COURSE_FAILED' });
    }
  });

  router.delete('/admin/simulated-courses', requireAdminFieldAuth, adminLimit, async (req, res) => {
    try {
      const deleted = await deleteSimulatedCourses();
      const stats = await recalcAllStats();
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'courses.delete_simulated',
          targetType: 'course',
          targetId: 'simulated',
          summary: `Admin deleted ${deleted.courses} simulated course(s) and ${deleted.events} simulated event(s)`,
          metadata: { ...deleted, simulated: true },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, deleted, recalc: stats });
    } catch {
      logFiveKEvent('field.admin_delete_simulated_courses_failed', { code: 'ADMIN_DELETE_SIMULATED_COURSES_FAILED' });
      return res.status(500).json({ ok: false, error: 'ADMIN_DELETE_SIMULATED_COURSES_FAILED' });
    }
  });

  router.put('/admin/events/:editionNumber', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const editionNumber = Number(req.params.editionNumber);
    if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
    const parsed = adminEventUpdateSchema.safeParse({ ...req.body, editionNumber });
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY', issues: parsed.error.issues?.slice(0, 20) });
    const courseSlug = String(parsed.data?.courseSlug || req.query?.courseSlug || req.body?.courseSlug || '').trim().toLowerCase();
    if (courseSlug && !(await isValidCourseSlug(courseSlug))) {
        const existing = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
        if (!existing) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      }
    try {
      const ev = await eventsRepo.findByEditionNumber(editionNumber, courseSlug);
      if (!ev) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });

      const nextDate = new Date(parsed.data.date);
      if (nextDate.toISOString().slice(0, 10) !== new Date(ev.date).toISOString().slice(0, 10)) {
        const start = new Date(nextDate.toISOString().slice(0, 10) + 'T00:00:00.000Z');
        const end = new Date(nextDate.toISOString().slice(0, 10) + 'T23:59:59.999Z');
        const conflict = await eventsRepo.findAnyByDateRange(start, end, ev.courseSlug || courseSlug);
        if (conflict && Number(conflict.editionNumber) !== editionNumber) {
          return res.status(409).json({ ok: false, error: 'SAME_DAY_CONFLICT' });
        }
      }

      const finishersInput = Array.isArray(parsed.data.finishers) ? parsed.data.finishers : [];
      const runnerIds = assertUniqueFinishers(finishersInput);
      const users = await usersRepo.findByNormalizedRunnerIds(runnerIds);
      const byNorm = new Map(users.map((u) => [String(u.normalizedRunnerId), u]));

      ev.date = new Date(parsed.data.date);
      ev.timezone = parsed.data.timezone || ev.timezone || 'Europe/Madrid';
      ev.locationName = parsed.data.locationName || ev.locationName;
      ev.distanceKm = parsed.data.distanceKm || ev.distanceKm || 5;
      ev.volunteersCount = parsed.data.volunteersCount ?? ev.volunteersCount ?? 0;
      ev.volunteers = Array.isArray(parsed.data.volunteers) ? parsed.data.volunteers : [];
      ev.notes = parsed.data.notes || '';
      ev.reviewerNotes = parsed.data.reviewerNotes || '';
      if (parsed.data.preStartChecklist && typeof parsed.data.preStartChecklist === 'object') ev.preStartChecklist = parsed.data.preStartChecklist;
      ev.finishers = buildFinisherDocs(finishersInput, byNorm, ev.distanceKm);
      ev.status = 'corrected';
      await eventsRepo.saveEvent(ev);

      const stats = await recalcAllStats();
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'event.correct',
          targetType: 'event',
          targetId: String(editionNumber),
          summary: `Admin corrected event #${editionNumber}`,
          metadata: { finishers: ev.finishers.length, recalc: stats, eventDate: ev.date.toISOString().slice(0, 10) },
        });
      } catch {
        // audit failure should not hide the saved event
      }
      logFiveKEvent('field.admin_correct_ok', { editionNumber, finishers: ev.finishers.length });
      return res.json({ ok: true, event: { editionNumber: ev.editionNumber, date: ev.date }, recalc: stats });
    } catch (err) {
      const code = String(err?.code || '');
      if (code === 'SAME_DAY_CONFLICT') return res.status(409).json({ ok: false, error: 'SAME_DAY_CONFLICT' });
      if (['DUPLICATE_POSITION', 'DUPLICATE_RUNNER'].includes(code)) {
        logFiveKEvent('field.admin_correct_failed', { code });
        return res.status(409).json({ ok: false, error: code });
      }
      logFiveKEvent('field.admin_correct_failed', { code: 'ADMIN_UPDATE_FAILED' });
      return res.status(500).json({ ok: false, error: 'ADMIN_UPDATE_FAILED' });
    }
  });

  router.post('/admin/audit-logs/prune', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsed = auditPruneSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const envDays = Number(env.FIVEK_VERDE_AUDIT_RETENTION_DAYS);
    const days = parsed.data.olderThanDays
      ?? (Number.isInteger(envDays) && envDays >= 1 && envDays <= 3650 ? envDays : 180);
    try {
      const result = await auditRepo.pruneOlderThan(days);
      const deleted = Number(result?.deletedCount || 0);
      logFiveKEvent('admin.audit_pruned', { days, deleted });
      return res.json({ ok: true, olderThanDays: days, deleted });
    } catch {
      logFiveKEvent('admin.audit_prune_failed', { code: 'AUDIT_PRUNE_FAILED' });
      return res.status(500).json({ ok: false, error: 'AUDIT_PRUNE_FAILED' });
    }
  });

  router.put('/admin/event-status', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const parsed = eventStatusByDateSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const courseSlug = String(parsed.data.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      if (!(await isValidCourseSlug(courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      const eventDate = parsed.data.eventDate;
      const nextMessage = parsed.data.state === 'normal' ? '' : (parsed.data.message || '');
      const previous = await FiveKVerdeEventStatus.findOne({ courseSlug, eventDate }).lean().catch(() => null);
      const prevState = previous?.state || 'normal';
      const prevMessage = previous?.message || '';
      const status = await FiveKVerdeEventStatus.findOneAndUpdate(
        { courseSlug, eventDate },
        { $set: { courseSlug, eventDate, editionNumber: parsed.data.editionNumber ?? null, state: parsed.data.state, message: nextMessage, updatedByRunnerId: req.fivekField?.runnerId || '' } },
        { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true }
      ).lean();

      // Publish a news notice for meaningful status changes (warning, cancelled, or return to normal).
      let newsPost = null;
      const statusChanged = parsed.data.state !== prevState || nextMessage !== prevMessage;
      if (statusChanged && (parsed.data.state !== 'normal' || prevState !== 'normal')) {
        const [yyyy, mm, dd] = eventDate.split('-');
        const dateLabel = `${dd}/${mm}/${yyyy}`;
        const stateWord = parsed.data.state === 'cancelled' ? 'cancelada' : parsed.data.state === 'warning' ? 'con aviso' : 'en estado normal';
        const title = `Quedada del ${dateLabel}: ${stateWord}`.slice(0, 200);
        const body = nextMessage
          ? `${nextMessage}\n\nQuedada del ${dateLabel}.`
          : parsed.data.state === 'normal'
            ? `La quedada del ${dateLabel} vuelve a su estado normal.`
            : `La quedada del ${dateLabel} ${parsed.data.state === 'cancelled' ? 'está cancelada' : 'tiene un aviso'}.`;
        try {
          newsPost = await newsRepo.createPost({
            courseSlug,
            title,
            body,
            kind: 'notice',
            source: 'event_status',
            eventDate,
            editionNumber: parsed.data.editionNumber ?? null,
            published: true,
            publishedAt: new Date(),
            authorRunnerId: req.fivekField?.runnerId || '',
          });
        } catch { /* ignore news failure */ }
      }

      // If a published event exists for this course+date, update it too.
      const start = new Date(eventDate + 'T00:00:00.000Z');
      const end = new Date(eventDate + 'T23:59:59.999Z');
      const ev = await FiveKVerdeEvent.findOne({ courseSlug, date: { $gte: start, $lte: end } });
      if (ev) {
        ev.publicStatus = parsed.data.state;
        ev.publicStatusMessage = parsed.data.state === 'normal' ? '' : (parsed.data.message || '');
        await ev.save();
      }

      let pushResult = null;
      if (parsed.data.notify === true && statusChanged && (parsed.data.state !== 'normal' || prevState !== 'normal')) {
        pushResult = await notifyDateStatusPush({ courseSlug, eventDate, state: parsed.data.state, message: nextMessage, deps });
      }
      if (pushResult) {
        try {
          await auditRepo.createLog({
            actorType: 'admin',
            actorRunnerId: req.fivekField?.runnerId || '',
            action: 'admin.notify_push',
            targetType: 'event_status',
            targetId: `${courseSlug}:${eventDate}`,
            summary: `Push (estado): ${pushResult.sent ?? 0} de ${pushResult.devices ?? 0} dispositivo(s) enviados · ${eventDate}`.slice(0, 200),
            metadata: { automatic: true, context: 'event_status', courseSlug, eventDate, editionNumber: parsed.data.editionNumber ?? null, state: parsed.data.state, newsPostId: newsPost ? String(newsPost._id) : null, sent: pushResult.sent ?? 0, failed: pushResult.failed ?? 0, devices: pushResult.devices ?? 0, androidDevices: pushResult.androidDevices ?? 0, webDevices: pushResult.webDevices ?? 0, audience: 'date' },
          });
        } catch { /* ignore audit errors */ }
      }
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'event.status_change',
          targetType: 'event_status',
          targetId: `${courseSlug}:${eventDate}`,
          summary: `Admin set event status ${parsed.data.state} for ${courseSlug} ${eventDate}`,
          metadata: { courseSlug, eventDate, editionNumber: parsed.data.editionNumber ?? null, state: parsed.data.state, message: parsed.data.state === 'normal' ? '' : (parsed.data.message || ''), actorLabel: req.fivekField?.runnerId || 'Admin' },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, status: { courseSlug, eventDate, state: status.state, message: status.message || '' }, newsPost: newsPost ? { id: String(newsPost._id), title: newsPost.title } : null, push: pushResult });
    } catch {
      return res.status(500).json({ ok: false, error: 'EVENT_STATUS_UPDATE_FAILED' });
    }
  });

  router.put('/admin/events/:editionNumber/status', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const editionNumber = Number(req.params.editionNumber);
    if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
    const parsed = eventStatusSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      if (parsed.data.courseSlug && !(await isValidCourseSlug(parsed.data.courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      const ev = await eventsRepo.findByEditionNumber(editionNumber, parsed.data.courseSlug || '');
      if (!ev) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      ev.publicStatus = parsed.data.state;
      ev.publicStatusMessage = parsed.data.state === 'normal' ? '' : (parsed.data.message || '');
      await eventsRepo.saveEvent(ev);
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'event.status_change',
          targetType: 'event',
          targetId: String(editionNumber),
          summary: `Admin set event #${editionNumber} status to ${parsed.data.state}`,
          metadata: { courseSlug: ev.courseSlug || '', editionNumber, state: parsed.data.state, hasMessage: !!ev.publicStatusMessage },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, event: { editionNumber: ev.editionNumber, courseSlug: ev.courseSlug, publicStatus: ev.publicStatus, publicStatusMessage: ev.publicStatusMessage || '' } });
    } catch {
      return res.status(500).json({ ok: false, error: 'EVENT_STATUS_UPDATE_FAILED' });
    }
  });

  router.delete('/admin/events/:editionNumber', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const editionNumber = Number(req.params.editionNumber);
    if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
    const courseSlug = String(req.query?.courseSlug || req.body?.courseSlug || '').trim().toLowerCase();
    if (courseSlug && !(await isValidCourseSlug(courseSlug))) {
        const existing = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
        if (!existing) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      }
    try {
      const ev = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
      if (!ev) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const isSimulated = !!ev.simulated || String(ev.draftId || '').startsWith('draft_sim_') || String(ev.notes || '').includes('Evento simulado');
      const isPendingOrDiscarded = ev.status === 'pending_review' || ev.status === 'discarded';
      if (!isSimulated && !isPendingOrDiscarded) return res.status(403).json({ ok: false, error: 'ONLY_SIMULATED_OR_PENDING_DELETE_ALLOWED' });
      const deleted = await eventsRepo.deleteByEditionNumber(editionNumber, courseSlug || ev.courseSlug || '');
      if (!deleted) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const stats = await recalcAllStats();
      const deletedSimulated = isSimulated;
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: deletedSimulated ? 'event.delete_simulated' : 'event.delete_pending',
          targetType: 'event',
          targetId: String(editionNumber),
          summary: deletedSimulated ? `Admin deleted simulated event #${editionNumber}` : `Admin deleted pending event #${editionNumber}`,
          metadata: { editionNumber, simulated: deletedSimulated, status: ev.status, eventDate: new Date(ev.date).toISOString().slice(0, 10), finishers: Array.isArray(ev.finishers) ? ev.finishers.length : 0, recalc: stats },
        });
      } catch {
        // audit failure should not hide the deletion
      }
      logFiveKEvent('field.admin_delete_ok', { editionNumber, simulated: deletedSimulated });
      return res.json({ ok: true, deleted: { editionNumber, date: ev.date, simulated: deletedSimulated }, recalc: stats });
    } catch {
      logFiveKEvent('field.admin_delete_failed', { code: 'ADMIN_DELETE_FAILED', editionNumber });
      return res.status(500).json({ ok: false, error: 'ADMIN_DELETE_FAILED' });
    }
  });

  router.delete('/admin/simulated-users', requireAdminFieldAuth, adminLimit, async (req, res) => {
    try {
      const result = await usersRepo.deleteSimulatedUsers();
      const deleted = Number(result?.deletedCount || 0);
      // Recalc in case simulated users were referenced in stats snapshots
      const stats = await recalcAllStats();
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'users.delete_simulated',
          targetType: 'users',
          targetId: 'simulated',
          summary: `Admin deleted ${deleted} simulated user(s)`,
          metadata: { deleted, simulated: true, recalc: stats },
        });
      } catch { /* ignore */ }
      logFiveKEvent('field.admin_delete_simulated_users_ok', { deleted });
      return res.json({ ok: true, deleted, recalc: stats });
    } catch {
      logFiveKEvent('field.admin_delete_simulated_users_failed', { code: 'ADMIN_DELETE_SIMULATED_USERS_FAILED' });
      return res.status(500).json({ ok: false, error: 'ADMIN_DELETE_SIMULATED_USERS_FAILED' });
    }
  });

  router.get('/admin/news', requireRaceDirectorFieldAuth, adminReadLimit, async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const [posts, status] = await Promise.all([
        newsRepo.listPublished(100, courseSlug),
        newsRepo.getStatus(courseSlug),
      ]);
      res.set('Cache-Control', 'no-store');
      return res.json({
        ok: true,
        courseSlug,
        status: {
          state: status?.state || 'normal',
          message: status?.message || '',
          updatedAt: status?.updatedAt || null,
        },
        posts: (posts || []).map((p) => ({
          id: String(p._id),
          title: p.title,
          body: p.body,
          kind: p.kind || 'notice',
          source: p.source || 'manual',
          eventDate: p.eventDate || '',
          editionNumber: p.editionNumber ?? null,
          courseSlug: p.courseSlug || courseSlug,
          authorRunnerId: p.authorRunnerId || '',
          publishedAt: p.publishedAt || p.createdAt || null,
        })),
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'NEWS_FAILED' });
    }
  });

  router.post('/admin/news', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const parsed = newsPostSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    if (!(await isValidCourseSlug(parsed.data.courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    try {
      const { notifyPush, notifyEmail, audience, date, ...postData } = parsed.data;
      const post = await newsRepo.createPost({
        ...postData,
        authorRunnerId: req.fivekField?.runnerId || '',
        publishedAt: postData.published ? new Date() : null,
      });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'news.create',
          targetType: 'news_post',
          targetId: String(post._id),
          summary: `Admin published news: ${post.title || ''}`.slice(0, 200),
          metadata: { courseSlug: post.courseSlug || parsed.data.courseSlug || '', kind: post.kind || 'notice', newsPostId: String(post._id), title: post.title || '' },
        });
      } catch { /* ignore */ }
      let notifications = { push: null, email: null };
      if (notifyPush || notifyEmail) {
        notifications = await notifyNewsPost(post, { notifyPush, notifyEmail, audience, date }, req);
      } else if (postData.published) {
        // Auto news-published push (separate toggle) when no manual push was chosen.
        try {
          const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('news.published_push');
          const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
          if (def && isCommTemplateEnabled(def, override)) {
            const msg = renderPushFromTemplate(def, override, { title: post.title || '' });
            const result = await sendPushToAll({ ...msg, url: '/news', type: 'news_published', category: def.category || 'news' }, env);
            notifications.push = result;
          }
        } catch { /* ignore */ }
      }
      return res.status(201).json({
        ok: true,
        post: { id: String(post._id), title: post.title },
        push: notifications.push,
        email: notifications.email,
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'NEWS_CREATE_FAILED' });
    }
  });

  router.put('/admin/news/:id', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-fA-F0-9]{24}$/.test(id)) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    const parsed = newsPostSchema.safeParse({ ...(req.body || {}), kind: req.body?.kind || 'notice', published: true });
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const post = await newsRepo.updatePost(id, {
        title: parsed.data.title,
        body: parsed.data.body || '',
        updatedByRunnerId: req.fivekField?.runnerId || '',
      });
      if (!post) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'news.update',
          targetType: 'news_post',
          targetId: id,
          summary: `Admin updated news: ${post.title || ''}`.slice(0, 200),
          metadata: { courseSlug: post.courseSlug || '' },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, post: { id: String(post._id), title: post.title, body: post.body || '' } });
    } catch {
      return res.status(500).json({ ok: false, error: 'NEWS_UPDATE_FAILED' });
    }
  });

  router.delete('/admin/news/:id', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-fA-F0-9]{24}$/.test(id)) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    try {
      const deleted = await newsRepo.deletePost(id);
      if (!deleted) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'news.delete',
          targetType: 'news_post',
          targetId: id,
          summary: `Admin deleted news post ${id}`,
          metadata: { courseSlug: deleted.courseSlug || '' },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'NEWS_DELETE_FAILED' });
    }
  });

  // Public list of clubs (for profile autofill)
  router.get('/clubs', async (_req, res) => {
    try {
      const clubs = await clubsRepo.list();
      // Merge distinct user clubs
      const db = getFiveKDb();
      const userClubs = db ? await db.collection('fivek_verde_users').distinct('club', { club: { $ne: '' } }) : [];
      const names = new Set(clubs.map((c) => String(c.name || '').trim().toLowerCase()));
      const merged = [...clubs];
      for (const uc of userClubs) {
        const n = String(uc || '').trim();
        if (n && !names.has(n.toLowerCase())) { names.add(n.toLowerCase()); merged.push({ _id: null, name: n, type: 'other', location: '', website: '', logoUrl: '', active: true }); }
      }
      res.set('Cache-Control', 'no-store');
      return res.json({ ok: true, clubs: merged.map((c) => ({ id: c._id ? String(c._id) : '', name: c.name, slug: c.slug || '', type: c.type, location: c.location, description: c.description || '', website: c.website, stravaUrl: c.stravaUrl || '', logoUrl: c.logoUrl, active: c.active !== false })) });
    } catch {
      return res.status(500).json({ ok: false, error: 'CLUBS_FAILED' });
    }
  });

  router.get('/clubs/:slug', async (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (!slug) return res.status(400).json({ ok: false, error: 'INVALID_SLUG' });
    try {
      const club = await clubsRepo.list(true).then((list) => list.find((c) => String(c.slug || '').toLowerCase() === slug || String(c.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-') === slug));
      if (!club) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      let stats = { participants: 0, volunteers: 0 };
      try { stats = await usersRepo.getClubMemberStats(club.name); } catch { /* counts are optional */ }
      res.set('Cache-Control', 'no-store');
      return res.json({ ok: true, club: { id: String(club._id), name: club.name, slug: club.slug || '', type: club.type, location: club.location, description: club.description || '', website: club.website, stravaUrl: club.stravaUrl || '', logoUrl: club.logoUrl, active: club.active !== false, participantsCount: stats.participants, volunteersCount: stats.volunteers } });
    } catch {
      return res.status(500).json({ ok: false, error: 'CLUB_FAILED' });
    }
  });

  router.get('/admin/clubs', requireAdminFieldAuth, adminReadLimit, async (_req, res) => {
    try {
      const clubs = await clubsRepo.list();
      res.set('Cache-Control', 'no-store');
      return res.json({ ok: true, clubs: clubs.map((c) => ({ id: String(c._id), name: c.name, slug: c.slug || '', type: c.type, location: c.location, description: c.description || '', website: c.website, stravaUrl: c.stravaUrl || '', logoUrl: c.logoUrl, active: c.active !== false, createdAt: c.createdAt })) });
    } catch {
      return res.status(500).json({ ok: false, error: 'CLUBS_FAILED' });
    }
  });

  router.post('/admin/clubs', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsed = clubCreateSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const club = await clubsRepo.create(parsed.data);
      try { await auditRepo.createLog({ actorType: 'admin', actorRunnerId: req.fivekField?.runnerId || '', action: 'club.create', targetType: 'club', targetId: String(club._id), summary: `Admin created club: ${club.name}`.slice(0, 200), metadata: { name: club.name } }); } catch {}
      return res.status(201).json({ ok: true, club: { id: String(club._id), name: club.name } });
    } catch (err) {
      if (String(err?.code) === '11000') return res.status(409).json({ ok: false, error: 'DUPLICATE_NAME' });
      return res.status(500).json({ ok: false, error: 'CLUB_CREATE_FAILED' });
    }
  });

  router.put('/admin/clubs/:id', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-fA-F0-9]{24}$/.test(id)) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    const parsed = clubUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const club = await clubsRepo.update(id, parsed.data);
      if (!club) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try { await auditRepo.createLog({ actorType: 'admin', actorRunnerId: req.fivekField?.runnerId || '', action: 'club.update', targetType: 'club', targetId: id, summary: `Admin updated club: ${club.name}`.slice(0, 200), metadata: { name: club.name } }); } catch {}
      return res.json({ ok: true, club: { id: String(club._id), name: club.name } });
    } catch {
      return res.status(500).json({ ok: false, error: 'CLUB_UPDATE_FAILED' });
    }
  });

  router.get('/admin/clubs/autofill', requireAdminFieldAuth, adminReadLimit, async (req, res) => {
    const raw = String(req.query?.url || '').trim();
    if (!raw) return res.status(400).json({ ok: false, error: 'MISSING_URL' });
    let url;
    try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return res.status(400).json({ ok: false, error: 'INVALID_URL' }); }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const r = await fetch(url.toString(), { signal: controller.signal, headers: { 'User-Agent': '5KLaVueltaVerde/1.0' } });
      if (!r.ok) return res.status(502).json({ ok: false, error: 'FETCH_FAILED' });
      const html = await r.text();
      const pick = (re) => { const m = html.match(re); return m ? m[1].trim() : ''; };
      const name = pick(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i)
        || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:site_name["']/i)
        || pick(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
        || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)
        || pick(/<title[^>]*>([^<]+)<\/title>/i);
      let appleTouch = pick(/<link[^>]+rel=["']apple-touch-icon["'][^>]+href=["']([^"']+)["']/i)
        || pick(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']apple-touch-icon["']/i);
      if (appleTouch) { try { appleTouch = new URL(appleTouch, url).toString(); } catch { appleTouch = ''; } }
      let favicon = pick(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/i)
        || pick(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*icon[^"']*["']/i);
      if (favicon) {
        try { favicon = new URL(favicon, url).toString(); } catch { favicon = ''; }
      } else {
        favicon = new URL('/favicon.ico', url).toString();
      }
      let logo = pick(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
        || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      if (logo) { try { logo = new URL(logo, url).toString(); } catch { logo = ''; } }
      const bestLogo = appleTouch || favicon || logo || '';
      const decodeEntities = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
      const rawDescription = pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
        || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i)
        || pick(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)
        || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i);
      const stravaMatch = html.match(/https?:\/\/[^"'\s<>]*strava\.com[^"'\s<>]*/i);
      const stravaUrl = stravaMatch ? stravaMatch[0].replace(/[)>,.;]+$/, '') : '';
      return res.json({ ok: true, name: name.slice(0, 80), description: decodeEntities(rawDescription).slice(0, 600), website: url.toString(), logoUrl: bestLogo.slice(0, 500), favicon: (appleTouch || favicon).slice(0, 500), stravaUrl: stravaUrl.slice(0, 254) });
    } catch {
      return res.status(502).json({ ok: false, error: 'FETCH_FAILED' });
    } finally {
      clearTimeout(timer);
    }
  });

  router.delete('/admin/clubs/:id', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-fA-F0-9]{24}$/.test(id)) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    try {
      const deleted = await clubsRepo.delete(id);
      if (!deleted) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try { await auditRepo.createLog({ actorType: 'admin', actorRunnerId: req.fivekField?.runnerId || '', action: 'club.delete', targetType: 'club', targetId: id, summary: `Admin deleted club ${id}`, metadata: {} }); } catch {}
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'CLUB_DELETE_FAILED' });
    }
  });

  let lastBackupTriggerAt = 0;
  const BACKUP_TRIGGER_COOLDOWN_MS = 10 * 60 * 1000;
  router.post('/admin/backup/trigger', requireAdminFieldAuth, adminLimit, async (_req, res) => {
    const now = Date.now();
    if (now - lastBackupTriggerAt < BACKUP_TRIGGER_COOLDOWN_MS) {
      const waitSec = Math.ceil((BACKUP_TRIGGER_COOLDOWN_MS - (now - lastBackupTriggerAt)) / 1000);
      return res.status(429).json({ ok: false, error: 'BACKUP_TRIGGER_COOLDOWN', waitSeconds: waitSec });
    }
    const token = String(process.env.GITHUB_BACKUP_TRIGGER_TOKEN || '').trim();
    if (!token) return res.status(503).json({ ok: false, error: 'GITHUB_TOKEN_MISSING' });
    const repo = String(process.env.GITHUB_BACKUP_REPO || 'atb1983/5k-vuelta').trim();
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/mongo-backup.yml/dispatches`, {
        method: 'POST',
        headers: {
          'Accept': 'application/vnd.github+json',
          'Authorization': `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: 'main' }),
      });
      if (r.status === 204) { lastBackupTriggerAt = Date.now(); return res.json({ ok: true }); }
      const text = await r.text().catch(() => '');
      return res.status(502).json({ ok: false, error: 'GITHUB_TRIGGER_FAILED', status: r.status, detail: text.slice(0, 200) });
    } catch {
      return res.status(500).json({ ok: false, error: 'GITHUB_TRIGGER_FAILED' });
    }
  });

  // Club verification requests (any logged-in user can request verification of a club).
  router.get('/club-verification-requests/mine', requireAnyUser, selfLimit, async (req, res) => {
    try {
      const runnerId = String(req.fivekField?.runnerId || '').trim();
      if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
      const requests = await clubVerificationRequestsRepo.listMine(runnerId.toLowerCase());
      return res.json({
        ok: true,
        requests: (requests || []).map((r) => ({
          id: String(r._id),
          requestedSlug: r.requestedSlug || '',
          clubName: r.clubName || '',
          type: r.type || 'running',
          location: r.location || '',
          description: r.description || '',
          website: r.website || '',
          stravaUrl: r.stravaUrl || '',
          logoUrl: r.logoUrl || '',
          note: r.note || '',
          status: r.status || 'pending',
          reviewNote: r.reviewNote || '',
          createdClubSlug: r.createdClubSlug || '',
          createdAt: r.createdAt || null,
          reviewedAt: r.reviewedAt || null,
        })),
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'CLUB_VERIFICATION_REQUESTS_FAILED' });
    }
  });

  router.post('/club-verification-requests', requireAnyUser, selfLimit, async (req, res) => {
    const parsed = clubVerificationRequestCreateSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const runnerId = String(req.fivekField?.runnerId || '').trim();
    if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
    try {
      const normalizedRunnerId = runnerId.toLowerCase();
      const user = await usersRepo.findByNormalizedRunnerId(normalizedRunnerId, { runnerId: 1, firstName: 1, lastName: 1, email: 1 });
      if (!user) return res.status(404).json({ ok: false, error: 'USER_NOT_FOUND' });
      const requestedName = clubPartKey(parsed.data.clubName);
      const requestedLocation = clubPartKey(parsed.data.location || '');
      const requestedSlug = clubSlugify(parsed.data.clubName);
      const clubKey = `${requestedName}|${requestedLocation}`;
      const clubs = await clubsRepo.list(true);
      const existing = (clubs || []).find((c) => clubPartKey(c.name) === requestedName && clubPartKey(c.location || '') === requestedLocation);
      if (existing) {
        return res.status(409).json({ ok: false, error: 'CLUB_ALREADY_VERIFIED', clubSlug: existing.slug || '' });
      }
      const existingMine = await clubVerificationRequestsRepo.findMineByKey(normalizedRunnerId, clubKey);
      if (existingMine) {
        if (existingMine.status === 'pending') return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_PENDING' });
        if (existingMine.status === 'accepted') return res.status(409).json({ ok: false, error: 'CLUB_ALREADY_VERIFIED', clubSlug: existingMine.createdClubSlug || '' });
        return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_DECLINED' });
      }
      const otherPending = await clubVerificationRequestsRepo.findPendingByKey(clubKey);
      if (otherPending) return res.status(409).json({ ok: false, error: 'CLUB_REQUEST_PENDING' });
      const pendingCount = await clubVerificationRequestsRepo.countPendingByRunner(normalizedRunnerId);
      if (pendingCount >= 5) return res.status(409).json({ ok: false, error: 'TOO_MANY_PENDING_REQUESTS' });
      const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || `@${user.runnerId || runnerId}`;
      const doc = await clubVerificationRequestsRepo.createPending({
        requestedSlug,
        requestKey: clubKey,
        clubName: parsed.data.clubName,
        type: parsed.data.type,
        location: parsed.data.location,
        description: parsed.data.description,
        website: parsed.data.website,
        stravaUrl: parsed.data.stravaUrl,
        logoUrl: parsed.data.logoUrl,
        note: parsed.data.note,
        runnerId: String(user.runnerId || runnerId),
        normalizedRunnerId,
        displayName,
        email: String(user.email || '').trim(),
      });
      return res.status(201).json({ ok: true, request: { id: String(doc._id), clubName: doc.clubName, status: doc.status } });
    } catch (err) {
      if (err?.code === 11000) return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_EXISTS' });
      return res.status(500).json({ ok: false, error: 'CLUB_VERIFICATION_REQUEST_CREATE_FAILED' });
    }
  });

  router.delete('/club-verification-requests/:id', requireAnyUser, selfLimit, async (req, res) => {
    const parsedId = rosterIdSchema.safeParse(req.params.id);
    if (!parsedId.success) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    const runnerId = String(req.fivekField?.runnerId || '').trim();
    if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
    try {
      const existing = await clubVerificationRequestsRepo.findMineById(parsedId.data, runnerId.toLowerCase());
      if (!existing) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      if (existing.status !== 'pending') return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_REVIEWED' });
      const result = await clubVerificationRequestsRepo.deleteMinePending(parsedId.data, runnerId.toLowerCase());
      if (!result?.deletedCount) return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_REVIEWED' });
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'CLUB_VERIFICATION_REQUEST_DELETE_FAILED' });
    }
  });

  router.get('/admin/club-verification-requests', requireAdminFieldAuth, adminReadLimit, async (_req, res) => {
    try {
      const requests = await clubVerificationRequestsRepo.listPending();
      return res.json({
        ok: true,
        requests: (requests || []).map((r) => ({
          id: String(r._id),
          requestedSlug: r.requestedSlug || '',
          clubName: r.clubName || '',
          type: r.type || 'running',
          location: r.location || '',
          description: r.description || '',
          website: r.website || '',
          stravaUrl: r.stravaUrl || '',
          logoUrl: r.logoUrl || '',
          note: r.note || '',
          runnerId: r.runnerId || '',
          displayName: r.displayName || '',
          email: r.email || '',
          status: r.status || 'pending',
          createdAt: r.createdAt || null,
        })),
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'CLUB_VERIFICATION_REQUESTS_FAILED' });
    }
  });

  router.put('/admin/club-verification-requests/:id', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsedId = rosterIdSchema.safeParse(req.params.id);
    if (!parsedId.success) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    const parsed = clubVerificationRequestEditSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const existing = await clubVerificationRequestsRepo.findPendingById(parsedId.data);
      if (!existing) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const nameKey = clubPartKey(parsed.data.clubName);
      const locationKey = clubPartKey(parsed.data.location || '');
      const requestKey = `${nameKey}|${locationKey}`;
      const otherPending = await clubVerificationRequestsRepo.findPendingByKey(requestKey);
      if (otherPending && String(otherPending._id) !== parsedId.data) {
        return res.status(409).json({ ok: false, error: 'CLUB_REQUEST_PENDING' });
      }
      const updated = await clubVerificationRequestsRepo.updatePending(parsedId.data, {
        requestedSlug: clubSlugify(parsed.data.clubName),
        requestKey,
        clubName: parsed.data.clubName,
        type: parsed.data.type,
        location: parsed.data.location,
        description: parsed.data.description,
        website: parsed.data.website,
        stravaUrl: parsed.data.stravaUrl,
        logoUrl: parsed.data.logoUrl,
        note: parsed.data.note,
      });
      if (!updated) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'club_verification.update',
          targetType: 'club_verification_request',
          targetId: parsedId.data,
          summary: `Admin edited club verification request for ${updated.clubName || 'club'}`,
          metadata: { clubName: updated.clubName || '', location: updated.location || '', requestedSlug: updated.requestedSlug || '' },
        });
      } catch { /* ignore audit errors */ }
      return res.json({ ok: true, request: { id: String(updated._id), clubName: updated.clubName, status: updated.status } });
    } catch (err) {
      if (String(err?.code) === '11000') return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_EXISTS' });
      return res.status(500).json({ ok: false, error: 'CLUB_VERIFICATION_REQUEST_UPDATE_FAILED' });
    }
  });

  router.patch('/admin/club-verification-requests/:id', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsedId = rosterIdSchema.safeParse(req.params.id);
    if (!parsedId.success) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    const parsed = clubVerificationRequestStatusSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const request = await clubVerificationRequestsRepo.findPendingById(parsedId.data);
      if (!request) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      let club = null;
      let effectiveStatus = parsed.data.status;
      let effectiveReviewNote = String(parsed.data.reviewNote || '').trim();
      let autoRejected = false;
      if (effectiveStatus === 'declined' && !effectiveReviewNote) {
        return res.status(400).json({ ok: false, error: 'REVIEW_NOTE_REQUIRED' });
      }
      if (effectiveStatus === 'accepted') {
        const requestedName = clubPartKey(request.clubName);
        const requestedLocation = clubPartKey(request.location || '');
        const existing = (await clubsRepo.list(true)).find((c) => clubPartKey(c.name) === requestedName && clubPartKey(c.location || '') === requestedLocation);
        if (existing) {
          club = existing;
          effectiveStatus = 'declined';
          effectiveReviewNote = 'Ya existe un club con el mismo nombre y ubicación en el directorio.';
          autoRejected = true;
        } else {
          const slug = clubSlugify(request.clubName);
          try {
            club = await clubsRepo.create({
              name: request.clubName,
              slug,
              type: request.type,
              location: request.location,
              description: request.description,
              website: request.website,
              stravaUrl: request.stravaUrl,
              logoUrl: request.logoUrl,
              active: true,
            });
          } catch (err) {
            if (String(err?.code) === '11000') return res.status(409).json({ ok: false, error: 'CLUB_ALREADY_EXISTS' });
            throw err;
          }
        }
      }
      const updated = await clubVerificationRequestsRepo.setStatus(
        parsedId.data,
        effectiveStatus,
        req.fivekField?.runnerId || '',
        effectiveReviewNote,
        club ? { id: String(club._id), slug: club.slug || clubSlugify(club.name) } : {}
      );
      if (!updated) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: effectiveStatus === 'accepted' ? 'club_verification.accept' : (autoRejected ? 'club_verification.auto_reject' : 'club_verification.decline'),
          targetType: 'club_verification_request',
          targetId: parsedId.data,
          summary: `Admin ${effectiveStatus} club verification request for ${request.clubName || request.requestedSlug || 'club'}${autoRejected ? ' (auto: duplicate name/location)' : ''}`,
          metadata: { clubName: request.clubName || '', requestedSlug: request.requestedSlug || '', status: effectiveStatus, autoRejected, clubSlug: club?.slug || '' },
        });
      } catch { /* ignore audit errors */ }
      let pushResult = null;
      if (parsed.data.notify === true) {
        const rid = String(request.normalizedRunnerId || request.runnerId || '').trim().toLowerCase();
        if (rid) {
          const accepted = effectiveStatus === 'accepted';
          const note = String(effectiveReviewNote || '').trim();
          const clubName = String(request.clubName || 'el club').trim();
          const statusLabel = accepted ? 'aceptada' : 'rechazada';
          const defaultBody = accepted
            ? `Tu solicitud para verificar ${clubName} ha sido aceptada. El club ya está en el directorio verificado.`
            : (note ? `Tu solicitud para verificar ${clubName} no ha sido aceptada. Motivo: ${note}` : `Tu solicitud para verificar ${clubName} no ha sido aceptada.`);
          const clubDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('club.verification_push');
          const clubOverride = clubDef ? await messageTemplatesRepo.getByKey(clubDef.key).catch(() => null) : null;
          const clubEnabled = !clubDef || isCommTemplateEnabled(clubDef, clubOverride);
          const clubMsg = clubDef
            ? renderPushFromTemplate(clubDef, clubOverride, { clubName, status: effectiveStatus, statusLabel, reviewNote: note, message: defaultBody })
            : { title: accepted ? 'Solicitud de verificación aceptada' : 'Solicitud de verificación rechazada', body: defaultBody };
          const url = accepted && (club?.slug || updated.createdClubSlug) ? `/club/${encodeURIComponent(club?.slug || updated.createdClubSlug)}` : '/verificar-club';
          if (clubEnabled) pushResult = await sendPushToRunnerIds([rid], { title: clubMsg.title, body: clubMsg.body.slice(0, 500), url, type: 'club_verification' }, env);
          try {
            await auditRepo.createLog({
              actorType: 'admin',
              actorRunnerId: req.fivekField?.runnerId || '',
              action: 'admin.notify_push',
              targetType: 'club_verification_request',
              targetId: parsedId.data,
              summary: `Push (verificación de club): ${pushResult.sent ?? 0} de ${pushResult.devices ?? 0} dispositivo(s) enviados`.slice(0, 200),
              metadata: { automatic: true, context: 'club_verification', sent: pushResult.sent ?? 0, failed: pushResult.failed ?? 0, devices: pushResult.devices ?? 0, androidDevices: pushResult.androidDevices ?? 0, webDevices: pushResult.webDevices ?? 0, audience: 'user' },
            });
          } catch { /* ignore audit errors */ }
        }
      }
      return res.json({
        ok: true,
        autoRejected,
        request: { id: String(updated._id), status: updated.status, reviewNote: updated.reviewNote || '', createdClubSlug: updated.createdClubSlug || '' },
        club: club ? { id: String(club._id), name: club.name, slug: club.slug || '' } : null,
        push: pushResult,
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'CLUB_VERIFICATION_REQUEST_UPDATE_FAILED' });
    }
  });

  router.put('/admin/status', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const parsed = newsStatusSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    if (!(await isValidCourseSlug(parsed.data.courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    try {
      const status = await newsRepo.upsertStatus({
        state: parsed.data.state,
        message: parsed.data.state === 'normal' ? '' : (parsed.data.message || ''),
        updatedByRunnerId: req.fivekField?.runnerId || '',
        courseSlug: parsed.data.courseSlug,
      });
      let pushResult = null;
      if (parsed.data.notify === true && parsed.data.state !== 'normal') {
        const stateLabel = parsed.data.state === 'cancelled' ? 'cancelado' : parsed.data.state === 'warning' ? 'con aviso' : 'en curso';
        const extra = String(parsed.data.message || '').trim();
        const body = extra || (parsed.data.state === 'cancelled'
          ? 'El recorrido está cancelado.'
          : parsed.data.state === 'warning'
            ? 'El recorrido tiene un aviso.'
            : 'El recorrido está en curso.');
        const courseStatusDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('course.status_push');
        const courseStatusOverride = courseStatusDef ? await messageTemplatesRepo.getByKey(courseStatusDef.key).catch(() => null) : null;
        const courseStatusEnabled = !courseStatusDef || isCommTemplateEnabled(courseStatusDef, courseStatusOverride);
        const courseStatusMsg = courseStatusDef
          ? renderPushFromTemplate(courseStatusDef, courseStatusOverride, { stateLabel, message: body, state: parsed.data.state })
          : { title: `Estado del recorrido: ${stateLabel}`, body: body.slice(0, 500) };
        if (courseStatusEnabled) pushResult = await sendPushToAll({ ...courseStatusMsg, url: '/', type: 'course_status' }, env);
        try {
          await auditRepo.createLog({
            actorType: 'admin',
            actorRunnerId: req.fivekField?.runnerId || '',
            action: 'admin.notify_push',
            targetType: 'course_status',
            targetId: String(parsed.data.courseSlug || status.courseSlug || ''),
            summary: `Push (estado del recorrido): ${pushResult.sent ?? 0} de ${pushResult.devices ?? 0} dispositivo(s) enviados`.slice(0, 200),
            metadata: { automatic: true, context: 'course_status', courseSlug: parsed.data.courseSlug || '', state: parsed.data.state, sent: pushResult.sent ?? 0, failed: pushResult.failed ?? 0, devices: pushResult.devices ?? 0, androidDevices: pushResult.androidDevices ?? 0, webDevices: pushResult.webDevices ?? 0, audience: 'all' },
          });
        } catch { /* ignore audit errors */ }
      }
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'course.status_change',
          targetType: 'course_status',
          targetId: String(parsed.data.courseSlug || status.courseSlug || ''),
          summary: `Admin set course status to ${parsed.data.state}`,
          metadata: { courseSlug: parsed.data.courseSlug || '', state: parsed.data.state, hasMessage: !!(parsed.data.message || '') },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, status: { state: status.state, message: status.message || '', updatedAt: status.updatedAt || null }, push: pushResult });
    } catch {
      return res.status(500).json({ ok: false, error: 'STATUS_UPDATE_FAILED' });
    }
  });

  const pendingEventDto = (ev) => ({
    editionNumber: ev.editionNumber,
    courseSlug: ev.courseSlug || 'ciudad-real-playa-park',
    date: ev.date,
    locationName: ev.locationName || '',
    volunteersCount: ev.volunteersCount || 0,
    volunteers: Array.isArray(ev.volunteers) ? ev.volunteers : [],
    finishersCount: Array.isArray(ev.finishers) ? ev.finishers.length : 0,
    recordedByRunnerId: ev.recordedByRunnerId || '',
    simulated: !!ev.simulated,
    status: ev.status,
    notes: ev.notes || '',
    reviewerNotes: ev.reviewerNotes || '',
    preStartChecklist: ev.preStartChecklist || {},
    discardedAt: ev.discardedAt || null,
    discardedByRunnerId: ev.discardedByRunnerId || '',
    updatedAt: ev.updatedAt || ev.createdAt || null,
  });

  router.get('/admin/events/pending', requireRaceDirectorFieldAuth, adminReadLimit, async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || '').trim().toLowerCase();
      const [events, discarded] = await Promise.all([
        eventsRepo.listPendingLean(courseSlug),
        eventsRepo.listDiscardedLean(courseSlug),
      ]);
      res.json({
        ok: true,
        events: (events || []).map(pendingEventDto),
        discarded: (discarded || []).map(pendingEventDto),
      });
    } catch (err) {
      console.warn('[5k-verde] admin.events.pending failed', err?.message || err);
      res.status(500).json({ ok: false, error: 'PENDING_EVENTS_FAILED' });
    }
  });

  router.post('/admin/events/discard', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    try {
      const editionNumber = Number(req.body?.editionNumber);
      const courseSlug = String(req.body?.courseSlug || '').trim().toLowerCase();
      if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
      if (!courseSlug) return res.status(400).json({ ok: false, error: 'COURSE_REQUIRED' });
      if (!(await isValidCourseSlug(courseSlug))) {
        const existing = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
        if (!existing) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      }
      const expected = `DESCARTAR #${editionNumber}`;
      const typed = String(req.body?.confirmation || '').trim().toUpperCase();
      if (typed !== expected) return res.status(400).json({ ok: false, error: 'CONFIRMATION_REQUIRED', expected });
      const ev = await eventsRepo.findPendingByEditionNumber(editionNumber, courseSlug);
      if (!ev) {
        const existing = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
        if (existing?.status === 'discarded') return res.status(409).json({ ok: false, error: 'ALREADY_DISCARDED' });
        if (existing && (existing.status === 'published' || existing.status === 'corrected')) return res.status(409).json({ ok: false, error: 'ALREADY_PUBLISHED' });
        return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      }
      ev.status = 'discarded';
      ev.discardedAt = new Date();
      ev.discardedByRunnerId = req.fivekField?.runnerId || '';
      await eventsRepo.saveEvent(ev);
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'event.discard',
          targetType: 'event',
          targetId: String(editionNumber),
          summary: `Admin discarded event #${editionNumber}`,
          metadata: { courseSlug, editionNumber, finishers: Array.isArray(ev.finishers) ? ev.finishers.length : 0 },
        });
      } catch {}
      res.json({ ok: true, editionNumber, courseSlug, status: 'discarded' });
    } catch (err) {
      console.warn('[5k-verde] admin.events.discard failed', err?.message || err);
      res.status(500).json({ ok: false, error: 'DISCARD_FAILED' });
    }
  });

  router.post('/admin/events/restore', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    try {
      const editionNumber = Number(req.body?.editionNumber);
      const courseSlug = String(req.body?.courseSlug || '').trim().toLowerCase();
      if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
      if (!courseSlug) return res.status(400).json({ ok: false, error: 'COURSE_REQUIRED' });
      if (!(await isValidCourseSlug(courseSlug))) {
        const existing = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
        if (!existing) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      }
      const ev = await eventsRepo.findByEditionNumber(editionNumber, courseSlug);
      if (!ev) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      if (ev.status === 'published' || ev.status === 'corrected') return res.status(409).json({ ok: false, error: 'ALREADY_PUBLISHED' });
      if (ev.status !== 'discarded') return res.status(409).json({ ok: false, error: 'ALREADY_PENDING' });
      const d = new Date(ev.date);
      if (!Number.isNaN(d.getTime())) {
        const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
        const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
        const sameDay = await eventsRepo.findAnyByDateRange(start, end, courseSlug);
        if (sameDay && Number(sameDay.editionNumber) !== editionNumber) {
          return res.status(409).json({ ok: false, error: 'SAME_DAY_CONFLICT', editionNumber: sameDay.editionNumber });
        }
      }
      ev.status = 'pending_review';
      ev.discardedAt = null;
      ev.discardedByRunnerId = '';
      await eventsRepo.saveEvent(ev);
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'event.restore_pending',
          targetType: 'event',
          targetId: String(editionNumber),
          summary: `Admin restored discarded event #${editionNumber} to pending review`,
          metadata: { courseSlug, editionNumber, finishers: Array.isArray(ev.finishers) ? ev.finishers.length : 0 },
        });
      } catch {}
      res.json({ ok: true, editionNumber, courseSlug, status: 'pending_review', event: ev.toObject() });
    } catch (err) {
      console.warn('[5k-verde] admin.events.restore failed', err?.message || err);
      res.status(500).json({ ok: false, error: 'RESTORE_FAILED' });
    }
  });

  router.post('/admin/events/approve', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    try {
      const editionNumber = Number(req.body?.editionNumber);
      let courseSlug = String(req.body?.courseSlug || '').trim().toLowerCase();
      if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
      if (courseSlug && !(await isValidCourseSlug(courseSlug))) {
        const existing = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
        if (!existing) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      }
      let ev = null;
      if (!courseSlug) {
        const matches = await eventsRepo.listPendingByEditionNumber(editionNumber);
        if (matches.length > 1) return res.status(400).json({ ok: false, error: 'COURSE_REQUIRED' });
        ev = matches[0] ? await eventsRepo.findPendingByEditionNumber(editionNumber, matches[0].courseSlug) : null;
      } else {
        ev = await eventsRepo.findPendingByEditionNumber(editionNumber, courseSlug);
      }
      if (!ev) {
        const existing = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
        if (existing && (existing.status === 'published' || existing.status === 'corrected')) {
          return res.json({ ok: true, alreadyPublished: true, editionNumber, courseSlug: existing.courseSlug || courseSlug });
        }
        return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      }
      if (ev.simulated) {
        if (req.fivekField?.scope !== 'admin') return res.status(403).json({ ok: false, error: 'ADMIN_ONLY_SIMULATED' });
        if (req.body?.confirmSimulated !== true) return res.status(409).json({ ok: false, error: 'SIMULATED_CONFIRMATION_REQUIRED' });
      }
      const notify = req.body?.notify === true;
      const beforeUsers = ev.simulated ? [] : await usersRepo.findAllForRecalc().catch(() => []);
      const beforeMap = new Map((beforeUsers || []).map((u) => [String(u._id || u.id), {
        totalRuns: Number(u.totalRuns || 0),
        volunteerCount: Number(u.volunteerCount || 0),
        normalizedRunnerId: String(u.normalizedRunnerId || u.runnerId || '').trim().toLowerCase(),
      }]));
      ev.status = 'published';
      await eventsRepo.saveEvent(ev);
      await recalcAllStats();
      let pushResult = null;
      if (!ev.simulated) {
        const dateStr = new Date(ev.date).toISOString().slice(0, 10);
        const [yyyy, mm, dd] = dateStr.split('-');
        const dateLabel = `${dd}/${mm}/${yyyy}`;
        // Thanks to assigned volunteers (own toggle).
        try {
          const thanksDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('volunteer.thanks_push');
          const thanksOverride = thanksDef ? await messageTemplatesRepo.getByKey(thanksDef.key).catch(() => null) : null;
          if (thanksDef && isCommTemplateEnabled(thanksDef, thanksOverride)) {
            const roster = await volunteerRosterRepo.listByDate(String(ev.courseSlug || courseSlug || '').toLowerCase(), dateStr).catch(() => []);
            const vIds = [...new Set((roster || []).map((v) => String(v.normalizedRunnerId || v.runnerId || '').trim().toLowerCase()).filter(Boolean))];
            if (vIds.length) {
              const thanksMsg = renderPushFromTemplate(thanksDef, thanksOverride, { editionNumber, dateLabel });
              await sendPushToRunnerIds(vIds, { ...thanksMsg, url: `/results/${dateStr}/`, type: 'volunteer_thanks', category: thanksDef.category || 'volunteer', fallbackEmail: !!thanksDef.fallbackEmail, templateKey: thanksDef.key, fallbackVars: { editionNumber, dateLabel } }, env);
            }
          }
        } catch { /* ignore */ }
        if (notify) {
          const ids = new Set();
          for (const f of (ev.finishers || [])) {
            const id = String(f?.runnerIdSnapshot || '').trim().toLowerCase();
            if (id && id !== 'unknown') ids.add(id);
          }
          for (const v of (ev.volunteers || [])) {
            const id = String(v?.runnerId || '').trim().toLowerCase();
            if (id) ids.add(id);
          }
          if (ids.size) {
            const pubDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('event.results_published_push');
            const pubOverride = pubDef ? await messageTemplatesRepo.getByKey(pubDef.key).catch(() => null) : null;
            const pubEnabled = !pubDef || isCommTemplateEnabled(pubDef, pubOverride);
            const pubMsg = pubDef
              ? renderPushFromTemplate(pubDef, pubOverride, { editionNumber, dateLabel, resultsUrl: `/results/${dateStr}/` })
              : { title: `Resultados publicados · Quedada #${editionNumber}`, body: `Ya puedes consultar los resultados de la quedada del ${dateLabel}.` };
            if (pubEnabled) pushResult = await sendPushToRunnerIds([...ids], { ...pubMsg, url: `/results/${dateStr}/`, type: 'event_published', category: pubDef?.category || 'results' }, env);
          }
          if (pushResult) {
            try {
              await auditRepo.createLog({
                actorType: 'admin',
                actorRunnerId: req.fivekField?.runnerId || '',
                action: 'admin.notify_push',
                targetType: 'event',
                targetId: String(editionNumber),
                summary: `Push (resultados publicados): ${pushResult.sent ?? 0} de ${pushResult.devices ?? 0} dispositivo(s) enviados · quedada #${editionNumber}`.slice(0, 200),
                metadata: { automatic: true, context: 'event_published', courseSlug: ev.courseSlug || courseSlug, editionNumber, eventDate: dateStr, sent: pushResult.sent ?? 0, failed: pushResult.failed ?? 0, devices: pushResult.devices ?? 0, androidDevices: pushResult.androidDevices ?? 0, webDevices: pushResult.webDevices ?? 0, audience: 'event' },
              });
            } catch { /* ignore audit errors */ }
          }
        }
        const milestoneStats = { sent: 0, failed: 0, devices: 0, messages: 0 };
        try {
          const afterUsers = await usersRepo.findAllForRecalc().catch(() => []);
          const afterMap = new Map((afterUsers || []).map((u) => [String(u._id || u.id), u]));
          const sendMilestone = async (rid, payload) => {
            const result = await sendPushToRunnerIds([rid], payload, env).catch(() => null);
            milestoneStats.messages += 1;
            milestoneStats.sent += result?.sent ?? 0;
            milestoneStats.failed += result?.failed ?? 0;
            milestoneStats.devices += result?.devices ?? 0;
          };
          for (const [uid, before] of beforeMap) {
            const u = afterMap.get(uid);
            if (!u) continue;
            const rid = String(u.normalizedRunnerId || u.runnerId || before.normalizedRunnerId || '').trim().toLowerCase();
            if (!rid) continue;
            const runsAfter = Number(u.totalRuns || 0);
            const runMilestone = milestone(runsAfter);
            const runMilestoneDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('milestone.run_push');
            const runMilestoneOverride = runMilestoneDef ? await messageTemplatesRepo.getByKey(runMilestoneDef.key).catch(() => null) : null;
            const volMilestoneDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('milestone.volunteer_push');
            const volMilestoneOverride = volMilestoneDef ? await messageTemplatesRepo.getByKey(volMilestoneDef.key).catch(() => null) : null;
            if (runsAfter > before.totalRuns && runMilestone && runMilestone !== milestone(before.totalRuns)) {
              const runMilestoneEnabled = !runMilestoneDef || isCommTemplateEnabled(runMilestoneDef, runMilestoneOverride);
              if (runMilestoneEnabled) {
                const msg = runMilestoneDef
                  ? renderPushFromTemplate(runMilestoneDef, runMilestoneOverride, { milestone: runMilestone })
                  : { title: `¡Nuevo hito: ${runMilestone} quedadas!`, body: `Has completado ${runMilestone} quedadas. ¡Sigue así!` };
                await sendMilestone(rid, { ...msg, url: '/me/', type: 'milestone' });
              }
            }
            const volAfter = Number(u.volunteerCount || 0);
            const volMilestone = volunteerMilestone(volAfter);
            if (volAfter > before.volunteerCount && volMilestone && volMilestone !== volunteerMilestone(before.volunteerCount)) {
              const volMilestoneEnabled = !volMilestoneDef || isCommTemplateEnabled(volMilestoneDef, volMilestoneOverride);
              if (volMilestoneEnabled) {
                const msg = volMilestoneDef
                  ? renderPushFromTemplate(volMilestoneDef, volMilestoneOverride, { milestone: volMilestone })
                  : { title: `¡Nuevo hito de voluntariado: ${volMilestone}!`, body: `Has completado ${volMilestone} voluntariados. ¡Gracias!` };
                await sendMilestone(rid, { ...msg, url: '/me/', type: 'milestone' });
              }
            }
          }
          if (milestoneStats.messages > 0) {
            try {
              await auditRepo.createLog({
                actorType: 'admin',
                actorRunnerId: req.fivekField?.runnerId || '',
                action: 'admin.notify_push',
                targetType: 'event',
                targetId: String(editionNumber),
                summary: `Push (hitos): ${milestoneStats.messages} mensaje(s), ${milestoneStats.sent} enviado(s) · quedada #${editionNumber}`.slice(0, 200),
                metadata: { automatic: true, context: 'milestone', courseSlug: ev.courseSlug || courseSlug, editionNumber, eventDate: dateStr, messages: milestoneStats.messages, sent: milestoneStats.sent, failed: milestoneStats.failed, devices: milestoneStats.devices, audience: 'user' },
              });
            } catch { /* ignore audit errors */ }
          }
        } catch { /* milestone pushes are best-effort */ }
      }
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'event.publish',
          targetType: 'event',
          targetId: String(editionNumber),
          summary: `Admin approved and published event #${editionNumber}`,
          metadata: { courseSlug: ev.courseSlug || courseSlug, finishers: Array.isArray(ev.finishers) ? ev.finishers.length : 0 },
        });
      } catch {}
      res.json({ ok: true, editionNumber, courseSlug: ev.courseSlug || courseSlug, status: 'published', push: pushResult });
    } catch {
      res.status(500).json({ ok: false, error: 'APPROVE_FAILED' });
    }
  });

  async function buildNotifyPreview(ev) {
    const users = await listEventEmailRecipients(ev);
    const base = String((env.APP_BASE_URL || env.BASE_URL || '')).replace(/\/+$/, '');
    const date = new Date(ev.date).toISOString().slice(0, 10);
    const resultsUrl = base ? `${base}/results/${date}/` : `/results/${date}/`;
    const recipients = (users || []).filter((u) => u && u.email).map((u) => ({
      runnerId: u.runnerId || '',
      displayName: safeName(u),
      emailMasked: maskEmail(u.email),
    }));
    const sample = recipients[0] || { runnerId: '', displayName: 'corredor/a', emailMasked: '' };
    const email = buildResultsReadyEmail({
      runnerId: sample.runnerId,
      displayName: sample.displayName,
      editionNumber: ev.editionNumber,
      date,
      resultsUrl,
    });
    return { sent: 0, recipientsCount: recipients.length, recipients, subject: email.subject, html: email.html, text: email.text, resultsUrl, date };
  }

  router.post('/admin/events/notify-results/preview', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const editionNumber = Number(req.body?.editionNumber);
    if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
    const courseSlug = String(req.body?.courseSlug || '').trim().toLowerCase();
    if (courseSlug && !(await isValidCourseSlug(courseSlug))) {
        const existing = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
        if (!existing) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      }
    try {
      const ev = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
      if (!ev) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const preview = await buildNotifyPreview(ev);
      return res.json({ ok: true, editionNumber, ...preview });
    } catch {
      return res.status(500).json({ ok: false, error: 'NOTIFY_PREVIEW_FAILED' });
    }
  });

  router.post('/admin/events/notify-results', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const editionNumber = Number(req.body?.editionNumber);
    if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
    const courseSlug = String(req.body?.courseSlug || '').trim().toLowerCase();
    if (courseSlug && !(await isValidCourseSlug(courseSlug))) {
        const existing = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
        if (!existing) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      }
    try {
      const ev = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
      if (!ev) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const result = await notifyFinishersResultsReady(ev, { simulated: !!ev.simulated, subject: String(req.body?.subject || '').slice(0, 200), text: String(req.body?.text || '').slice(0, 20000) });
      logFiveKEvent('field.results_email_manual', { editionNumber, sent: result?.sent || 0 });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'event.notify_results',
          targetType: 'event',
          targetId: String(editionNumber),
          summary: `Admin sent results emails for event #${editionNumber} (${result?.sent || 0})`,
          metadata: { courseSlug: ev.courseSlug || courseSlug || '', editionNumber, sent: result?.sent || 0 },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, sent: result?.sent || 0 });
    } catch {
      return res.status(500).json({ ok: false, error: 'NOTIFY_RESULTS_FAILED' });
    }
  });

  async function buildReportDraft(ev) {
    const finishers = Array.isArray(ev.finishers) ? ev.finishers : [];
    const volsRaw = (Array.isArray(ev.volunteers) ? ev.volunteers : [])
      .map((v) => ({ runnerId: String(v?.runnerId || '').trim(), role: String(v?.role || 'Voluntario').trim() || 'Voluntario' }))
      .filter((v) => v.runnerId);
    const finisherRunnerIds = (Array.isArray(ev.finishers) ? ev.finishers : [])
      .map((f) => String(f?.runnerIdSnapshot || '').trim())
      .filter((r) => r && r !== 'Unknown');
    let userMap = new Map();
    const allIds = [...new Set([...volsRaw.map((v) => v.runnerId), ...finisherRunnerIds])];
    if (allIds.length) {
      const users = await usersRepo.findByNormalizedRunnerIds(allIds.map((r) => r.toLowerCase()), { runnerId: 1, firstName: 1, lastName: 1, showFullName: 1 }).catch(() => []);
      for (const u of users || []) userMap.set(String(u.runnerId || '').toLowerCase(), u);
    }
    const resolveName = (rid, fallback) => {
      const u = rid ? userMap.get(String(rid).toLowerCase()) : null;
      if (u) {
        const full = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
        if (u.showFullName && full) return full;
        return `@${u.runnerId}`;
      }
      return fallback;
    };
    const volunteers = volsRaw.map((v) => {
      const u = userMap.get(v.runnerId.toLowerCase());
      const full = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
      return { runnerId: v.runnerId, name: (u?.showFullName && full) ? full : (u ? `@${u.runnerId}` : v.runnerId), role: v.role };
    });
    const date = new Date(ev.date).toISOString().slice(0, 10);
    const male = finishers.find((f) => f.genderSnapshot === 'Male' && f.genderPosition === 1);
    const female = finishers.find((f) => f.genderSnapshot === 'Female' && f.genderPosition === 1);
    const fmt = (sec) => {
      const total = Math.round(Number(sec) || 0);
      const m = Math.floor(total / 60);
      const s = total % 60;
      return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    };
    const top = finishers.slice().sort((a,b)=> (a.position||0)-(b.position||0)).slice(0, 10);
    const lines = [];
    lines.push(`Edición #${ev.editionNumber} de 5K La Vuelta Verde (${date}).`);
    lines.push('');
    lines.push(`Llegadas: ${finishers.length}. Voluntarios: ${volunteers.length || Number(ev.volunteersCount) || 0}.`);
    if (male) lines.push(`Primer hombre: ${resolveName(male.runnerIdSnapshot, male.displayNameSnapshot || male.runnerIdSnapshot || '—')} (${fmt(male.timeSeconds)}).`);
    if (female) lines.push(`Primera mujer: ${resolveName(female.runnerIdSnapshot, female.displayNameSnapshot || female.runnerIdSnapshot || '—')} (${fmt(female.timeSeconds)}).`);
    if (top.length) {
      lines.push('');
      lines.push('Top 10:');
      for (const f of top) {
        lines.push(`${f.position}. ${resolveName(f.runnerIdSnapshot, f.displayNameSnapshot || f.runnerIdSnapshot || 'Unknown')} — ${fmt(f.timeSeconds)}`);
      }
    }
    if (volunteers.length) {
      lines.push('');
      lines.push(`Voluntarios (${volunteers.length}):`);
      for (const v of volunteers) lines.push(`- ${v.name} (${v.runnerId}) — ${v.role}`);
      lines.push('');
      lines.push('¡Gracias a todas las personas voluntarias que hicieron posible esta quedada!');
    }
    lines.push('');
    lines.push('Gracias a todas las personas que participaron.');
    return {
      title: `Informe de carrera — Edición #${ev.editionNumber} (${date})`,
      body: lines.join('\n'),
      editionNumber: ev.editionNumber,
      date,
      finishersCount: finishers.length,
    };
  }

  router.post('/admin/news/preview-report', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const parsed = generateReportSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    if (parsed.data.courseSlug && !(await isValidCourseSlug(parsed.data.courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    try {
      const ev = await eventsRepo.findByEditionNumberLean(parsed.data.editionNumber, parsed.data.courseSlug || '');
      if (!ev) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const courseSlug = parsed.data.courseSlug || ev.courseSlug || 'ciudad-real-playa-park';
      const draft = await buildReportDraft(ev);
      const existing = await newsRepo.findReportForEvent(ev.editionNumber, courseSlug).catch(() => null);
      if (existing) {
        return res.json({ ok: true, report: { ...draft, title: existing.title || draft.title, body: existing.body || draft.body, courseSlug, existingPostId: String(existing._id) } });
      }
      return res.json({ ok: true, report: { ...draft, courseSlug } });
    } catch {
      return res.status(500).json({ ok: false, error: 'REPORT_PREVIEW_FAILED' });
    }
  });

  router.post('/admin/news/generate-report', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const parsed = generateReportSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    if (parsed.data.courseSlug && !(await isValidCourseSlug(parsed.data.courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    try {
      const ev = await eventsRepo.findByEditionNumberLean(parsed.data.editionNumber, parsed.data.courseSlug || '');
      if (!ev) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const draft = await buildReportDraft(ev);
      const courseSlug = parsed.data.courseSlug || ev.courseSlug || 'ciudad-real-playa-park';
      const title = String(parsed.data.title || '').trim() || draft.title;
      const body = String(parsed.data.body || '').trim() || draft.body;
      const existing = await newsRepo.findReportForEvent(ev.editionNumber, courseSlug).catch(() => null);
      let post;
      let updated = false;
      if (existing?._id) {
        post = await newsRepo.updatePost(existing._id, { title, body, published: true, publishedAt: existing.publishedAt || new Date() });
        updated = true;
      } else {
        post = await newsRepo.createPost({
          title,
          body,
          kind: 'report',
          editionNumber: ev.editionNumber,
          courseSlug,
          published: true,
          publishedAt: new Date(),
          authorRunnerId: req.fivekField?.runnerId || '',
        });
      }
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: updated ? 'news.update_report' : 'news.generate_report',
          targetType: 'news_post',
          targetId: String(post._id),
          summary: `${updated ? 'Admin updated' : 'Admin generated'} race report for edition #${ev.editionNumber}`,
          metadata: { courseSlug, editionNumber: ev.editionNumber },
        });
      } catch { /* ignore */ }
      return res.status(updated ? 200 : 201).json({ ok: true, updated, post: { id: String(post._id), title: post.title, editionNumber: ev.editionNumber } });
    } catch {
      return res.status(500).json({ ok: false, error: 'REPORT_GENERATE_FAILED' });
    }
  });

  router.get('/admin/volunteers', requireRaceDirectorFieldAuth, adminReadLimit, async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const docs = await volunteerRepo.list(courseSlug);
      const runnerIds = [...new Set(docs.map((v) => String(v.normalizedRunnerId || '').trim().toLowerCase()).filter(Boolean))];
      const users = runnerIds.length
        ? await usersRepo.findByNormalizedRunnerIds(runnerIds, { runnerId: 1, email: 1, firstName: 1, lastName: 1, showFullName: 1, isAdmin: 1, isRaceDirector: 1 })
        : [];
      const userById = new Map((Array.isArray(users) ? users : []).map((u) => [String(u.runnerId || '').trim().toLowerCase(), u]));
      return res.json({
        ok: true,
        courseSlug,
        volunteers: docs.map((v) => {
          const u = userById.get(String(v.normalizedRunnerId || '').trim().toLowerCase());
          const fullName = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
          return {
            id: String(v._id || ''),
            runnerId: v.runnerId || '',
            name: v.name || '',
            defaultRole: v.defaultRole || 'Voluntario',
            email: req.fivekField?.scope === 'admin' ? String(u?.email || '').trim() : '',
            emailMasked: maskEmail(u?.email || ''),
            publicName: fullName || '',
            isAdmin: !!u?.isAdmin,
            isRaceDirector: !!u?.isRaceDirector,
          };
        }),
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'VOLUNTEERS_FAILED' });
    }
  });

  async function normalizeVolunteerInput(data) {
    const courseSlug = data.courseSlug.trim().toLowerCase() || 'ciudad-real-playa-park';
    let runnerId = String(data.runnerId || '').trim();
    let name = String(data.name || '').trim();
    let normalizedRunnerId = '';
    if (runnerId) {
      normalizedRunnerId = runnerId.toLowerCase();
      const user = await usersRepo.findByNormalizedRunnerId(normalizedRunnerId, { runnerId: 1 });
      if (!user) return { error: 'RUNNER_NOT_FOUND' };
      runnerId = String(user.runnerId || runnerId);
      normalizedRunnerId = runnerId.toLowerCase();
      name = '';
    } else {
      if (!name) return { error: 'INVALID_BODY' };
    }
    return {
      courseSlug,
      runnerId,
      normalizedRunnerId,
      name,
      normalizedName: name.toLowerCase(),
      defaultRole: data.defaultRole || 'Voluntario',
    };
  }

  router.post('/admin/volunteers', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const parsed = volunteerEntrySchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const normalized = await normalizeVolunteerInput(parsed.data);
      if (normalized.error) return res.status(404).json({ ok: false, error: normalized.error });
      if (!(await isValidCourseSlug(normalized.courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      const duplicate = await volunteerRepo.findDuplicate(normalized);
      if (duplicate) return res.status(409).json({ ok: false, error: 'DUPLICATE_VOLUNTEER' });
      const doc = await volunteerRepo.create({ ...normalized, createdByRunnerId: req.fivekField?.runnerId || '' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'volunteer.add',
          targetType: 'volunteer',
          targetId: String(doc._id),
          summary: `Admin added volunteer ${doc.runnerId || doc.name} (${doc.defaultRole})`,
          metadata: { courseSlug: normalized.courseSlug, role: doc.defaultRole },
        });
      } catch { /* ignore audit errors */ }
      return res.status(201).json({ ok: true, volunteer: { id: String(doc._id), runnerId: doc.runnerId || '', name: doc.name || '', defaultRole: doc.defaultRole || 'Voluntario' } });
    } catch {
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_ADD_FAILED' });
    }
  });

  router.put('/admin/volunteers/:id', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const parsedId = rosterIdSchema.safeParse(req.params.id);
    if (!parsedId.success) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    const parsed = volunteerEntrySchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const normalized = await normalizeVolunteerInput(parsed.data);
      if (normalized.error) return res.status(404).json({ ok: false, error: normalized.error });
      if (!(await isValidCourseSlug(normalized.courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
      const duplicate = await volunteerRepo.findDuplicate(normalized, parsedId.data);
      if (duplicate) return res.status(409).json({ ok: false, error: 'DUPLICATE_VOLUNTEER' });
      const doc = await volunteerRepo.updateById(parsedId.data, normalized);
      if (!doc) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'volunteer.update',
          targetType: 'volunteer',
          targetId: parsedId.data,
          summary: `Admin updated volunteer ${doc.runnerId || doc.name}`,
          metadata: { courseSlug: normalized.courseSlug, role: doc.defaultRole },
        });
      } catch { /* ignore audit errors */ }
      return res.json({ ok: true, volunteer: { id: String(doc._id), runnerId: doc.runnerId || '', name: doc.name || '', defaultRole: doc.defaultRole || 'Voluntario' } });
    } catch {
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_UPDATE_FAILED' });
    }
  });

  router.delete('/admin/volunteers/:id', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsedId = rosterIdSchema.safeParse(req.params.id);
    if (!parsedId.success) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    try {
      const existing = await volunteerRepo.findById(parsedId.data).catch(() => null);
      const result = await volunteerRepo.deleteById(parsedId.data);
      if (!result?.deletedCount) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        const who = existing?.runnerId || existing?.name || 'voluntario';
        const role = existing?.defaultRole ? ` (${existing.defaultRole})` : '';
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'volunteer.remove',
          targetType: 'volunteer',
          targetId: parsedId.data,
          summary: `Admin removed volunteer ${who}${role} from team list`,
          metadata: { courseSlug: existing?.courseSlug || '', runnerId: existing?.runnerId || '', name: existing?.name || '', defaultRole: existing?.defaultRole || '' },
        });
      } catch { /* ignore audit errors */ }
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_DELETE_FAILED' });
    }
  });

  router.get('/admin/volunteer-roster', requireRaceDirectorFieldAuth, adminReadLimit, async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const today = new Date().toISOString().slice(0, 10);
      const entries = await volunteerRosterRepo.listFrom(courseSlug, today);
      const dates = await buildRosterDates(entries, { includeEmail: true });
      const isAdminScope = req.fivekField?.scope === 'admin';
      const safeDates = dates.map((day) => ({
        ...day,
        volunteers: (day.volunteers || []).map((v) => {
          const rawEmail = String(v.email || '').trim();
          return { ...v, email: isAdminScope ? rawEmail : '', emailMasked: maskEmail(rawEmail) };
        }),
      }));
      return res.json({ ok: true, courseSlug, today, dates: safeDates });
    } catch {
      return res.status(500).json({ ok: false, error: 'ROSTER_FAILED' });
    }
  });

  router.post('/admin/volunteer-roster', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const parsed = rosterEntrySchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const courseSlug = parsed.data.courseSlug.trim().toLowerCase() || 'ciudad-real-playa-park';
    if (!(await isValidCourseSlug(courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    if (parsed.data.date < new Date().toISOString().slice(0, 10)) {
      return res.status(400).json({ ok: false, error: 'PAST_DATE_NOT_ALLOWED' });
    }
    try {
      let runnerId = String(parsed.data.runnerId || '').trim();
      let name = String(parsed.data.name || '').trim();
      let normalizedRunnerId = '';
      let userId = null;
      if (runnerId) {
        normalizedRunnerId = runnerId.toLowerCase();
        const user = await usersRepo.findByNormalizedRunnerId(normalizedRunnerId, { runnerId: 1 });
        if (!user) return res.status(404).json({ ok: false, error: 'RUNNER_NOT_FOUND' });
        runnerId = String(user.runnerId || runnerId);
        normalizedRunnerId = runnerId.toLowerCase();
        userId = user._id || null;
        name = '';
      }
      const duplicate = await volunteerRosterRepo.findDuplicate({ courseSlug, date: parsed.data.date, role: parsed.data.role, normalizedRunnerId, name });
      if (duplicate) return res.status(409).json({ ok: false, error: 'DUPLICATE_ROSTER_ENTRY' });
      const conflict = await findVolunteerDateConflict({ date: parsed.data.date, courseSlug, normalizedRunnerId, name, userId });
      if (conflict) return res.status(409).json({ ok: false, ...conflict });
      const doc = await volunteerRosterRepo.create({
        courseSlug,
        date: parsed.data.date,
        role: parsed.data.role,
        runnerId,
        normalizedRunnerId,
        name: runnerId ? '' : name,
        createdByRunnerId: req.fivekField?.runnerId || '',
      });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'roster.add',
          targetType: 'volunteer_roster',
          targetId: String(doc._id),
          summary: `Admin added ${runnerId || name} as ${parsed.data.role} on ${parsed.data.date}`,
          metadata: { courseSlug, date: parsed.data.date, role: parsed.data.role },
        });
      } catch { /* ignore audit errors */ }
      return res.status(201).json({ ok: true, entry: { id: String(doc._id) } });
    } catch {
      return res.status(500).json({ ok: false, error: 'ROSTER_ADD_FAILED' });
    }
  });

  router.delete('/admin/volunteer-roster/:id', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsedId = rosterIdSchema.safeParse(req.params.id);
    if (!parsedId.success) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    try {
      const existing = await volunteerRosterRepo.findById(parsedId.data).catch(() => null);
      const result = await volunteerRosterRepo.deleteById(parsedId.data);
      if (!result?.deletedCount) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        const who = existing?.runnerId || existing?.name || 'voluntario';
        const role = existing?.role ? ` (${existing.role})` : '';
        const date = existing?.date ? ` ${existing.date}` : '';
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'roster.remove',
          targetType: 'volunteer_roster',
          targetId: parsedId.data,
          summary: `Admin removed ${who}${role}${date} from roster`,
          metadata: { courseSlug: existing?.courseSlug || '', date: existing?.date || '', role: existing?.role || '', runnerId: existing?.runnerId || '', name: existing?.name || '' },
        });
      } catch { /* ignore audit errors */ }
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'ROSTER_DELETE_FAILED' });
    }
  });

  // Volunteer self-requests (logged-in volunteer): "I can help on date X"
  const volunteerRequestSchema = z.object({
    courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
    date: z.string().trim().refine(isValidCalendarDate, { message: 'INVALID_DATE' }),
    note: z.string().trim().max(280).optional().default(''),
  });
  const volunteerRequestStatusSchema = z.object({
    status: z.enum(['accepted', 'declined']),
    reviewNote: z.string().trim().max(500).optional().default(''),
    notify: z.boolean().optional().default(false),
  });

  router.get('/volunteer-requests/mine', requireFieldAuth, selfLimit, async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const runnerId = String(req.fivekField?.runnerId || '').trim();
      if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
      const today = new Date().toISOString().slice(0, 10);
      const normalizedRunnerId = runnerId.toLowerCase();
      const [requests, allRequests, allAttendance, allRoster] = await Promise.all([
        volunteerRequestsRepo.listMine(courseSlug, normalizedRunnerId, today),
        volunteerRequestsRepo.listAllMine(normalizedRunnerId, today),
        attendanceRepo.listAllMine(normalizedRunnerId, today),
        volunteerRosterRepo.listMineFrom(normalizedRunnerId, today),
      ]);
      const conflicts = {};
      for (const row of allRoster || []) {
        if (!row.date) continue;
        conflicts[row.date] = { type: 'volunteer', courseSlug: row.courseSlug || '', otherCourse: row.courseSlug !== courseSlug };
      }
      for (const row of allAttendance || []) {
        if (!row.date) continue;
        conflicts[row.date] = { type: 'running', courseSlug: row.courseSlug || '', otherCourse: row.courseSlug !== courseSlug };
      }
      for (const row of allRequests || []) {
        if (!row.date || !['pending', 'accepted'].includes(row.status)) continue;
        if (row.courseSlug === courseSlug) continue;
        if (conflicts[row.date]) continue;
        conflicts[row.date] = { type: 'volunteer_request', courseSlug: row.courseSlug || '', otherCourse: true };
      }
      return res.json({
        ok: true,
        requests: requests.map((r) => ({ id: String(r._id), date: r.date, status: r.status, note: r.note || '', reviewNote: r.reviewNote || '' })),
        conflicts,
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_REQUESTS_FAILED' });
    }
  });

  router.get('/volunteer-roster/mine', requireFieldAuth, selfLimit, async (req, res) => {
    try {
      const runnerId = String(req.fivekField?.runnerId || '').trim();
      if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
      const today = new Date().toISOString().slice(0, 10);
      const normalizedRunnerId = runnerId.toLowerCase();
      const entries = await volunteerRosterRepo.listMineFrom(normalizedRunnerId, today);
      return res.json({
        ok: true,
        entries: (entries || []).map((e) => ({
          id: String(e._id),
          courseSlug: String(e.courseSlug || '').trim().toLowerCase(),
          date: String(e.date || '').slice(0, 10),
          role: String(e.role || 'Voluntario'),
        })),
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'ROSTER_MINE_FAILED' });
    }
  });

  router.post('/volunteer-requests', requireFieldAuth, selfLimit, async (req, res) => {
    const parsed = volunteerRequestSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const courseSlug = parsed.data.courseSlug.trim().toLowerCase() || 'ciudad-real-playa-park';
    if (!(await isValidCourseSlug(courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    const today = new Date().toISOString().slice(0, 10);
    if (parsed.data.date < today) return res.status(400).json({ ok: false, error: 'PAST_DATE_NOT_ALLOWED' });
    const runnerId = String(req.fivekField?.runnerId || '').trim();
    if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
    try {
      const user = await usersRepo.findByNormalizedRunnerId(runnerId.toLowerCase(), { runnerId: 1, firstName: 1, lastName: 1, isVolunteer: 1 });
      if (!user || user.isVolunteer !== true) return res.status(403).json({ ok: false, error: 'VOLUNTEER_ONLY' });
      const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || `@${user.runnerId || runnerId}`;
      const normalizedRunnerId = String(user.runnerId || runnerId).toLowerCase();
      const existingMine = await volunteerRequestsRepo.findMineOne(courseSlug, parsed.data.date, normalizedRunnerId);
      if (existingMine) {
        if (existingMine.status === 'pending') return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_PENDING' });
        if (existingMine.status === 'accepted') {
          const stillAssigned = await volunteerRosterRepo.findMineOnDate(normalizedRunnerId, parsed.data.date);
          if (stillAssigned) return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_ACCEPTED' });
          // Withdrawn (accepted but no longer assigned): allow re-requesting.
          await volunteerRequestsRepo.deleteMineAny(courseSlug, parsed.data.date, normalizedRunnerId);
        } else {
          return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_DECLINED' });
        }
      }
      const [attendanceRows, rosterHit, otherRequest, pendingMine] = await Promise.all([
        attendanceRepo.listAllMine(normalizedRunnerId, parsed.data.date),
        volunteerRosterRepo.findMineOnDate(normalizedRunnerId, parsed.data.date),
        volunteerRequestsRepo.findActiveOtherCourse(normalizedRunnerId, parsed.data.date, courseSlug),
        volunteerRequestsRepo.listAllMine(normalizedRunnerId, today),
      ]);
      if ((attendanceRows || []).some((r) => r.date === parsed.data.date)) {
        return res.status(409).json({ ok: false, error: 'ALREADY_RUNNING' });
      }
      if (rosterHit) return res.status(409).json({ ok: false, error: 'ALREADY_VOLUNTEER' });
      if (otherRequest) return res.status(409).json({ ok: false, error: 'VOLUNTEER_REQUEST_OTHER_COURSE' });
      if ((pendingMine || []).filter((r) => r.status === 'pending').length >= 8) {
        return res.status(409).json({ ok: false, error: 'TOO_MANY_PENDING_REQUESTS' });
      }
      const doc = await volunteerRequestsRepo.createPending({
        courseSlug,
        date: parsed.data.date,
        runnerId: String(user.runnerId || runnerId),
        normalizedRunnerId: String(user.runnerId || runnerId).toLowerCase(),
        displayName,
        note: parsed.data.note || '',
      });
      try {
        const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('volunteer.request_received_push');
        const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
        if (def && isCommTemplateEnabled(def, override)) {
          const [yyyy, mm, dd] = String(parsed.data.date || '').split('-');
          const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : String(parsed.data.date || '');
          const msg = renderPushFromTemplate(def, override, { dateLabel });
          await sendPushToRunnerIds([normalizedRunnerId], { ...msg, url: '/volunteer', type: 'volunteer_request_received', category: def.category || 'volunteer', fallbackEmail: !!def.fallbackEmail, templateKey: def.key, fallbackVars: { dateLabel } }, env);
        }
      } catch { /* ignore */ }
      return res.status(201).json({ ok: true, request: { id: String(doc._id), date: doc.date, status: doc.status } });
    } catch (err) {
      if (err?.code === 11000) return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_EXISTS' });
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_REQUEST_CREATE_FAILED' });
    }
  });

  router.delete('/volunteer-requests/mine', requireFieldAuth, selfLimit, async (req, res) => {
    const parsed = volunteerRequestSchema.pick({ courseSlug: true, date: true }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const courseSlug = parsed.data.courseSlug.trim().toLowerCase() || 'ciudad-real-playa-park';
    if (!(await isValidCourseSlug(courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    const runnerId = String(req.fivekField?.runnerId || '').trim();
    if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
    try {
      const existing = await volunteerRequestsRepo.findMineOne?.(courseSlug, parsed.data.date, runnerId.toLowerCase());
      if (existing?.status === 'accepted') {
        return res.status(409).json({ ok: false, error: 'ACCEPTED_REQUEST_CONTACT_ADMIN' });
      }
      if (existing?.status === 'declined') {
        return res.status(409).json({ ok: false, error: 'DECLINED_REQUEST_CONTACT_ADMIN' });
      }
      await volunteerRequestsRepo.deleteMine(courseSlug, parsed.data.date, runnerId.toLowerCase());
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_REQUEST_DELETE_FAILED' });
    }
  });

  // Attendance intent ("Me apunto" / planner sync). Any logged-in user.
  const attendanceSchema = z.object({
    courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
    date: z.string().trim().refine(isValidCalendarDate, { message: 'INVALID_DATE' }),
  });

  router.get('/attendance/mine', requireAnyUser, selfLimit, async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const runnerId = String(req.fivekField?.runnerId || '').trim();
      if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
      const today = new Date().toISOString().slice(0, 10);
      const normalizedRunnerId = runnerId.toLowerCase();
      const [items, all] = await Promise.all([
        attendanceRepo.listMine(courseSlug, normalizedRunnerId, today),
        attendanceRepo.listAllMine(normalizedRunnerId, today),
      ]);
      const currentDates = new Set((items || []).map((r) => r.date));
      const otherRows = (all || []).filter((row) => row.courseSlug && row.courseSlug !== courseSlug && row.date && !currentDates.has(row.date));
      const otherDates = {};
      if (otherRows.length) {
        const nameBySlug = new Map(loadCourses().map((c) => [c.slug, c.name]));
        const simDocs = await simulatedCoursesRepo.list().catch(() => []);
        for (const sim of simDocs || []) if (sim?.slug) nameBySlug.set(sim.slug, sim.name || sim.slug);
        for (const row of otherRows) {
          otherDates[row.date] = {
            courseSlug: row.courseSlug,
            courseName: nameBySlug.get(row.courseSlug) || row.courseSlug,
          };
        }
      }
      return res.json({ ok: true, dates: items.map((r) => r.date), otherDates });
    } catch {
      return res.status(500).json({ ok: false, error: 'ATTENDANCE_FAILED' });
    }
  });

  router.post('/attendance', requireAnyUser, selfLimit, async (req, res) => {
    const parsed = attendanceSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const courseSlug = parsed.data.courseSlug.trim().toLowerCase() || 'ciudad-real-playa-park';
    if (!(await isValidCourseSlug(courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    const today = new Date().toISOString().slice(0, 10);
    if (parsed.data.date < today) return res.status(400).json({ ok: false, error: 'PAST_DATE_NOT_ALLOWED' });
    const runnerId = String(req.fivekField?.runnerId || '').trim();
    if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
    try {
      const user = await usersRepo.findByNormalizedRunnerId(runnerId.toLowerCase(), { runnerId: 1, firstName: 1, lastName: 1 });
      if (!user) return res.status(404).json({ ok: false, error: 'USER_NOT_FOUND' });
      const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || `@${user.runnerId || runnerId}`;
      const normalizedRunnerId = String(user.runnerId || runnerId).toLowerCase();
      const [otherCourse, rosterHit, activeVolRequest, existingMine] = await Promise.all([
        attendanceRepo.findOtherCourseByRunnerDate(normalizedRunnerId, parsed.data.date, courseSlug),
        volunteerRosterRepo.findMineOnDate(normalizedRunnerId, parsed.data.date),
        volunteerRequestsRepo.findActiveForDate(normalizedRunnerId, parsed.data.date),
        attendanceRepo.listAllMine(normalizedRunnerId, '2000-01-01').catch(() => []),
      ]);
      if (otherCourse) return res.status(409).json({ ok: false, error: 'ATTENDANCE_OTHER_COURSE', courseSlug: otherCourse.courseSlug || '' });
      if (rosterHit) return res.status(409).json({ ok: false, error: 'ATTENDANCE_VOLUNTEER_CONFLICT' });
      if (activeVolRequest) return res.status(409).json({ ok: false, error: 'ATTENDANCE_VOLUNTEER_REQUEST_CONFLICT' });
      const isFirstAttendance = !Array.isArray(existingMine) || existingMine.length === 0;
      const alreadyAttendingThisDate = (Array.isArray(existingMine) ? existingMine : []).some((r) => String(r?.date || '') === String(parsed.data.date || '') && String(r?.courseSlug || '') === courseSlug);
      await attendanceRepo.upsert({
        courseSlug,
        date: parsed.data.date,
        runnerId: String(user.runnerId || runnerId),
        normalizedRunnerId,
        displayName,
      });
      if (isFirstAttendance) {
        try {
          const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('event.first_registration_push');
          const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
          if (def && isCommTemplateEnabled(def, override)) {
            const [yyyy, mm, dd] = String(parsed.data.date || '').split('-');
            const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : String(parsed.data.date || '');
            const msg = renderPushFromTemplate(def, override, { displayName, dateLabel, eventUrl: '/' });
            await sendPushToRunnerIds([normalizedRunnerId], { ...msg, url: '/', type: 'attendance_first', category: def.category || 'reminders', fallbackEmail: !!def.fallbackEmail, templateKey: def.key, fallbackVars: { displayName, dateLabel, eventUrl: '/' } }, env);
          }
        } catch { /* ignore */ }
      } else if (!alreadyAttendingThisDate) {
        try {
          const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('event.attendance_confirm_push');
          const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
          if (def && isCommTemplateEnabled(def, override)) {
            const [yyyy, mm, dd] = String(parsed.data.date || '').split('-');
            const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : String(parsed.data.date || '');
            const msg = renderPushFromTemplate(def, override, { displayName, dateLabel, eventUrl: '/' });
            await sendPushToRunnerIds([normalizedRunnerId], { ...msg, url: '/', type: 'attendance_confirm', category: def.category || 'reminders', fallbackEmail: !!def.fallbackEmail, templateKey: def.key, fallbackVars: { displayName, dateLabel, eventUrl: '/' } }, env);
          }
        } catch { /* ignore */ }
      }
      return res.status(201).json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'ATTENDANCE_CREATE_FAILED' });
    }
  });

  router.delete('/attendance/mine', requireAnyUser, selfLimit, async (req, res) => {
    const parsed = attendanceSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const courseSlug = parsed.data.courseSlug.trim().toLowerCase() || 'ciudad-real-playa-park';
    if (!(await isValidCourseSlug(courseSlug))) return res.status(400).json({ ok: false, error: 'INVALID_COURSE' });
    const runnerId = String(req.fivekField?.runnerId || '').trim();
    if (!runnerId) return res.status(400).json({ ok: false, error: 'RUNNER_ID_REQUIRED' });
    try {
      await attendanceRepo.deleteMine(courseSlug, parsed.data.date, runnerId.toLowerCase());
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'ATTENDANCE_DELETE_FAILED' });
    }
  });

  router.get('/admin/attendance/counts', requireRaceDirectorFieldAuth, adminReadLimit, async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const dates = String(req.query?.dates || '').split(',').map((s) => s.trim().slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 20);
      const counts = await attendanceRepo.countByDates(courseSlug, dates);
      return res.json({ ok: true, counts: Object.fromEntries(counts.entries()) });
    } catch {
      return res.status(500).json({ ok: false, error: 'ATTENDANCE_COUNTS_FAILED' });
    }
  });

  router.get('/admin/volunteer-requests', requireRaceDirectorFieldAuth, adminReadLimit, async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const today = new Date().toISOString().slice(0, 10);
      const requests = await volunteerRequestsRepo.listPending(courseSlug, today);
      const runnerIds = [...new Set(requests.map((r) => String(r.normalizedRunnerId || '').trim().toLowerCase()).filter(Boolean))];
      const users = runnerIds.length ? await usersRepo.findByNormalizedRunnerIds(runnerIds, { runnerId: 1, email: 1, firstName: 1, lastName: 1 }) : [];
      const emailById = new Map((Array.isArray(users) ? users : []).map((u) => [String(u.runnerId || '').toLowerCase(), String(u.email || '').trim()]));
      const isAdminScope = req.fivekField?.scope === 'admin';
      return res.json({ ok: true, requests: requests.map((r) => {
        const rawEmail = emailById.get(String(r.normalizedRunnerId || r.runnerId || '').toLowerCase()) || '';
        return {
          id: String(r._id),
          date: r.date,
          runnerId: r.runnerId || '',
          displayName: r.displayName || '',
          email: isAdminScope ? rawEmail : '',
          emailMasked: maskEmail(rawEmail),
          note: r.note || '',
          reviewNote: r.reviewNote || '',
          status: r.status,
          createdAt: r.createdAt,
        };
      }) });
    } catch {
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_REQUESTS_FAILED' });
    }
  });

  router.patch('/admin/volunteer-requests/:id', requireRaceDirectorFieldAuth, adminLimit, async (req, res) => {
    const parsedId = rosterIdSchema.safeParse(req.params.id);
    if (!parsedId.success) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    const parsed = volunteerRequestStatusSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const request = await volunteerRequestsRepo.findById(parsedId.data);
      if (!request) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      if (request.status !== 'pending') return res.status(409).json({ ok: false, error: 'REQUEST_ALREADY_REVIEWED' });
      const today = new Date().toISOString().slice(0, 10);
      if (parsed.data.status === 'accepted' && String(request.date || '') < today) {
        return res.status(409).json({ ok: false, error: 'PAST_DATE_NOT_ALLOWED' });
      }
      if (parsed.data.status === 'accepted') {
        const normalizedId = String(request.normalizedRunnerId || request.runnerId || '').trim().toLowerCase();
        const user = normalizedId
          ? await usersRepo.findByNormalizedRunnerId(normalizedId, { _id: 1 }).catch(() => null)
          : null;
        const conflict = await findVolunteerDateConflict({
          date: String(request.date || ''),
          courseSlug: String(request.courseSlug || '').trim().toLowerCase(),
          normalizedRunnerId: normalizedId,
          name: request.displayName || '',
          userId: user?._id || null,
        });
        if (conflict) return res.status(409).json({ ok: false, ...conflict });
      }
      const updated = await volunteerRequestsRepo.setStatus(parsedId.data, parsed.data.status, req.fivekField?.runnerId || '', parsed.data.reviewNote || '');
      if (!updated) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      // When accepted, add to roster and ensure volunteer exists in team.
      if (parsed.data.status === 'accepted') {
        const entry = {
          courseSlug: updated.courseSlug,
          date: updated.date,
          role: 'Voluntario',
          runnerId: updated.runnerId || '',
          normalizedRunnerId: updated.normalizedRunnerId || '',
          name: '',
          createdByRunnerId: req.fivekField?.runnerId || '',
        };
        const duplicate = await volunteerRosterRepo.findDuplicate(entry).catch(() => null);
        if (!duplicate) await volunteerRosterRepo.create(entry).catch(() => null);

        if (entry.runnerId) {
          const teamDup = await volunteerRepo.findDuplicate({ courseSlug: updated.courseSlug, normalizedRunnerId: entry.normalizedRunnerId, normalizedName: '' }).catch(() => null);
          if (!teamDup) {
            await volunteerRepo.create({
              courseSlug: updated.courseSlug,
              runnerId: entry.runnerId,
              normalizedRunnerId: entry.normalizedRunnerId,
              name: '',
              normalizedName: '',
              defaultRole: 'Voluntario',
              createdByRunnerId: req.fivekField?.runnerId || '',
            }).catch(() => null);
          }
        }
      }
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: parsed.data.status === 'accepted' ? 'volunteer_request.accept' : 'volunteer_request.decline',
          targetType: 'volunteer_request',
          targetId: parsedId.data,
          summary: `Admin ${parsed.data.status} volunteer request for ${updated.runnerId || updated.displayName || 'volunteer'} on ${updated.date}`,
          metadata: { courseSlug: updated.courseSlug || '', runnerId: updated.runnerId || '', date: updated.date || '', status: parsed.data.status },
        });
      } catch { /* ignore audit errors */ }
      let pushResult = null;
      if (parsed.data.notify === true) {
        const rid = String(updated.normalizedRunnerId || updated.runnerId || '').trim().toLowerCase();
        if (rid) {
          const [yyyy, mm, dd] = String(updated.date || '').split('-');
          const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : String(updated.date || '');
          const note = String(parsed.data.reviewNote || '').trim();
          const accepted = parsed.data.status === 'accepted';
          const statusLabel = accepted ? 'aceptada' : 'rechazada';
          const defaultBody = accepted
            ? `Tu solicitud para la quedada del ${dateLabel} ha sido aceptada. Ya estás en el equipo de voluntariado.`
            : (note ? `Tu solicitud para la quedada del ${dateLabel} no ha sido aceptada. Motivo: ${note}` : `Tu solicitud para la quedada del ${dateLabel} no ha sido aceptada.`);
          const volReqDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('volunteer.request_push');
          const volReqOverride = volReqDef ? await messageTemplatesRepo.getByKey(volReqDef.key).catch(() => null) : null;
          const volReqEnabled = !volReqDef || isCommTemplateEnabled(volReqDef, volReqOverride);
          const volReqMsg = volReqDef
            ? renderPushFromTemplate(volReqDef, volReqOverride, { dateLabel, status: parsed.data.status, statusLabel, reviewNote: note, message: defaultBody })
            : { title: accepted ? 'Solicitud de voluntariado aceptada' : 'Solicitud de voluntariado rechazada', body: defaultBody };
          if (volReqEnabled) pushResult = await sendPushToRunnerIds([rid], { title: volReqMsg.title, body: volReqMsg.body.slice(0, 500), url: '/volunteer', type: 'volunteer_request' }, env);
          try {
            await auditRepo.createLog({
              actorType: 'admin',
              actorRunnerId: req.fivekField?.runnerId || '',
              action: 'admin.notify_push',
              targetType: 'volunteer_request',
              targetId: parsedId.data,
              summary: `Push (solicitud de voluntariado): ${pushResult.sent ?? 0} de ${pushResult.devices ?? 0} dispositivo(s) enviados`.slice(0, 200),
              metadata: { automatic: true, context: 'volunteer_request', courseSlug: updated.courseSlug || '', date: updated.date || '', status: parsed.data.status, sent: pushResult.sent ?? 0, failed: pushResult.failed ?? 0, devices: pushResult.devices ?? 0, androidDevices: pushResult.androidDevices ?? 0, webDevices: pushResult.webDevices ?? 0, audience: 'user' },
            });
          } catch { /* ignore audit errors */ }
        }
      }
      return res.json({ ok: true, request: { id: String(updated._id), status: updated.status }, push: pushResult });
    } catch {
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_REQUEST_UPDATE_FAILED' });
    }
  });

  const adminPushSchema = z.object({
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(500),
    url: z.string().trim().max(300).optional().default('/'),
    audience: z.enum(['all', 'user', 'volunteers', 'date', 'event']).optional().default('all'),
    user: z.string().trim().max(254).optional().default(''),
    date: z.string().trim().refine(isValidCalendarDate, { message: 'INVALID_DATE' }).optional(),
    editionNumber: z.number().int().min(1).optional(),
    courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
    scheduledAt: z.string().trim().max(40).optional().default(''),
  });
  async function adminPushRecipientIds(data) {
    if (data.audience === 'user') {
      const raw = String(data.user || '').trim().toLowerCase().replace(/^@+/, '');
      if (!raw) return [];
      const user = raw.includes('@') ? await usersRepo.findByEmail(raw) : await usersRepo.findByNormalizedRunnerId(raw);
      return user?.normalizedRunnerId ? [user.normalizedRunnerId] : [];
    }
    if (data.audience === 'volunteers') {
      const rows = await usersRepo.listVolunteerRunnerIds().catch(() => []);
      return (rows || []).map((r) => r.normalizedRunnerId).filter(Boolean);
    }
    if (data.audience === 'date') {
      if (!data.date) return [];
      const courseSlug = String(data.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const [intents, requests, roster] = await Promise.all([
        attendanceRepo.listByDate(courseSlug, data.date).catch(() => []),
        volunteerRequestsRepo.listActiveByDate(courseSlug, data.date).catch(() => []),
        volunteerRosterRepo.listByDate(courseSlug, data.date).catch(() => []),
      ]);
      const ids = new Set();
      for (const row of [...(intents || []), ...(requests || []), ...(roster || [])]) {
        const id = String(row?.normalizedRunnerId || '').trim().toLowerCase();
        if (id) ids.add(id);
      }
      return [...ids];
    }
    if (data.audience === 'event') {
      if (!data.editionNumber) return [];
      const courseSlug = String(data.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const ev = await eventsRepo.findByEditionNumberLean(data.editionNumber, courseSlug).catch(() => null);
      const ids = new Set();
      for (const f of (ev?.finishers || [])) {
        const id = String(f?.runnerIdSnapshot || '').trim().toLowerCase();
        if (id && id !== 'unknown') ids.add(id);
      }
      for (const v of (ev?.volunteers || [])) {
        const id = String(v?.runnerId || '').trim().toLowerCase();
        if (id) ids.add(id);
      }
      return [...ids];
    }
    return null; // all
  }
  async function resolveAdminPush(data) {
    const disabled = await getDisabledPushSet();
    let recipientIds = await adminPushRecipientIds(data);
    if (Array.isArray(recipientIds)) recipientIds = recipientIds.filter((id) => !disabled.has(String(id || '').toLowerCase()));
    const tokens = recipientIds === null ? await pushTokensRepo.listAll() : await pushTokensRepo.listByRunnerIds(recipientIds);
    const activeTokens = (tokens || []).filter((t) => t.token && !disabled.has(String(t.normalizedRunnerId || '').toLowerCase()));
    const list = activeTokens.map((t) => t.token);
    const subs = recipientIds === null ? await webPushSubsRepo.listAll() : await webPushSubsRepo.listByRunnerIds(recipientIds);
    const webList = (subs || []).filter((s) => s.endpoint && s.p256dh && s.auth && !disabled.has(String(s.normalizedRunnerId || '').toLowerCase()));
    const userKeys = new Set();
    for (const item of [...activeTokens, ...webList]) {
      const id = String(item.normalizedRunnerId || '').trim().toLowerCase();
      if (id) userKeys.add(id);
    }
    return { recipientIds, tokens: list, webSubs: webList, users: userKeys.size };
  }
  router.post('/admin/notify-push/preview', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsed = adminPushSchema.partial({ title: true, body: true }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    if (parsed.data.audience === 'user' && !String(parsed.data.user || '').trim()) return res.status(400).json({ ok: false, error: 'USER_REQUIRED' });
    if (parsed.data.audience === 'date' && !parsed.data.date) return res.status(400).json({ ok: false, error: 'DATE_REQUIRED' });
    try {
      const { recipientIds, tokens, webSubs, users } = await resolveAdminPush(parsed.data);
      const devices = tokens.length + webSubs.length;
      return res.json({
        ok: true,
        recipients: recipientIds === null ? null : recipientIds.length,
        users: users || (Array.isArray(recipientIds) ? recipientIds.length : 0),
        androidDevices: tokens.length,
        webDevices: webSubs.length,
        devices,
        webPushConfigured: webPushConfigured(deps.env || process.env),
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'PUSH_PREVIEW_FAILED' });
    }
  });
  router.post('/admin/notify-push', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsed = adminPushSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    if (parsed.data.audience === 'user' && !String(parsed.data.user || '').trim()) {
      return res.status(400).json({ ok: false, error: 'USER_REQUIRED' });
    }
    if (parsed.data.audience === 'date' && !parsed.data.date) {
      return res.status(400).json({ ok: false, error: 'DATE_REQUIRED' });
    }
    try {
      const scheduledAt = String(parsed.data.scheduledAt || '').trim();
      if (scheduledAt) {
        const when = new Date(scheduledAt);
        if (!Number.isNaN(when.getTime()) && when.getTime() > Date.now() + 30_000) {
          const db = getFiveKDb();
          if (db) {
            await db.collection('fivek_verde_scheduled_comms').insertOne({
              kind: 'push',
              payload: { ...parsed.data, scheduledAt: when.toISOString() },
              scheduledAt: when,
              status: 'pending',
              createdAt: new Date(),
              createdBy: req.fivekField?.runnerId || '',
            });
            return res.json({ ok: true, scheduled: true, scheduledAt: when.toISOString() });
          }
        }
      }
      const { recipientIds, tokens: list, webSubs } = await resolveAdminPush(parsed.data);
      if ((!list.length && !webSubs.length) || (Array.isArray(recipientIds) && !recipientIds.length)) {
        return res.json({ ok: true, sent: 0, failed: 0, devices: 0, recipients: recipientIds?.length ?? 0 });
      }
      const url = String(parsed.data.url || '/').trim() || '/';
      const env = deps.env || process.env;
      let sent = 0;
      let failed = 0;
      let androidSent = 0;
      let webSent = 0;
      let androidError = '';
      const errors = [];
      if (list.length) {
        const result = await sendPush(list, { title: parsed.data.title, body: parsed.data.body, data: { url, type: 'admin' } }, env);
        if (result?.invalidTokens?.length) await pushTokensRepo.deleteByTokens(result.invalidTokens).catch(() => {});
        if (result?.error === 'FCM_TOKEN_FAILED' || (result?.skipped && list.length)) androidError = 'PUSH_NOT_CONFIGURED';
        androidSent = result?.sent ?? 0;
        sent += androidSent;
        failed += result?.failed ?? 0;
        if (result?.error) errors.push(`Android:${result.error}`);
        if (Array.isArray(result?.errors)) errors.push(...result.errors.map((e) => `Android:${e}`));
      }
      if (webSubs.length) {
        const wresult = await sendWebPush(webSubs, { title: parsed.data.title, body: parsed.data.body, url }, env);
        if (wresult?.invalidEndpoints?.length) await webPushSubsRepo.deleteByEndpoints(wresult.invalidEndpoints).catch(() => {});
        webSent = wresult?.sent ?? 0;
        sent += webSent;
        failed += wresult?.failed ?? 0;
        if (wresult?.error) errors.push(`Web:${wresult.error}`);
        if (Array.isArray(wresult?.errors)) errors.push(...wresult.errors.map((e) => `Web:${e}`));
      }
      const devices = list.length + webSubs.length;
      const audienceLabel = parsed.data.audience === 'user' ? `user ${parsed.data.user.includes('@') ? maskEmail(parsed.data.user) : parsed.data.user}`
        : parsed.data.audience === 'volunteers' ? 'volunteers'
        : parsed.data.audience === 'date' ? `date ${parsed.data.date} (${parsed.data.courseSlug || 'ciudad-real-playa-park'})`
        : 'all devices';
      const resultSummary = `Push: ${sent} de ${devices} dispositivo(s) enviados (Android ${androidSent}/${list.length}, Web ${webSent}/${webSubs.length})${failed ? `, ${failed} fallo(s)` : ''}${errors.length ? ` · ${errors.slice(0, 3).join(', ')}` : ''} · ${audienceLabel}`;
      if (androidError === 'PUSH_NOT_CONFIGURED' && sent === 0) {
        try {
          await auditRepo.createLog({
            actorType: 'admin', actorRunnerId: req.fivekField?.runnerId || '', action: 'admin.notify_push', targetType: 'push',
            summary: resultSummary + ' (push not configured)',
            metadata: { sent, failed, devices, androidDevices: list.length, webDevices: webSubs.length, androidSent, webSent, errors, audience: parsed.data.audience, recipients: recipientIds?.length ?? null },
          });
        } catch { /* ignore */ }
        return res.status(503).json({ ok: false, error: 'PUSH_NOT_CONFIGURED' });
      }
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'admin.notify_push',
          targetType: 'push',
          summary: resultSummary,
          metadata: { sent, failed, devices, androidDevices: list.length, webDevices: webSubs.length, androidSent, webSent, errors, audience: parsed.data.audience, recipients: recipientIds?.length ?? null },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, sent, failed, devices, androidDevices: list.length, webDevices: webSubs.length, androidSent, webSent, errors, recipients: recipientIds?.length ?? null });
    } catch {
      logFiveKEvent('admin.notify_push_failed', { code: 'PUSH_SEND_FAILED' });
      return res.status(500).json({ ok: false, error: 'PUSH_SEND_FAILED' });
    }
  });

  const adminEmailSchema = z.object({
    subject: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(5000),
    url: z.string().trim().max(300).optional().default('/'),
    audience: z.enum(['all', 'user', 'volunteers', 'date', 'event']).optional().default('all'),
    user: z.string().trim().max(254).optional().default(''),
    date: z.string().trim().refine(isValidCalendarDate, { message: 'INVALID_DATE' }).optional(),
    editionNumber: z.number().int().min(1).optional(),
    courseSlug: z.string().trim().min(1).max(80).optional().default('ciudad-real-playa-park'),
    scheduledAt: z.string().trim().max(40).optional().default(''),
  });
  async function resolveAdminEmailRecipients(data) {
    const ids = await adminPushRecipientIds(data);
    if (Array.isArray(ids) && ids.length === 0) return [];
    const users = ids === null
      ? await usersRepo.listAllWithEmail().catch(() => [])
      : await usersRepo.findByNormalizedRunnerIds(ids, { email: 1, runnerId: 1, normalizedRunnerId: 1, firstName: 1, lastName: 1 }).catch(() => []);
    const seen = new Set();
    return (users || []).filter((u) => {
      const email = String(u?.email || '').trim().toLowerCase();
      if (!email || seen.has(email)) return false;
      seen.add(email);
      return true;
    }).map((u) => ({ ...u, email: String(u.email).trim().toLowerCase() }));
  }
  function buildAdminCustomEmail({ subject, body, url }) {
    const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const safeSubject = String(subject || '').trim() || 'Mensaje de 5K La Vuelta Verde';
    const safeBody = String(body || '').trim();
    const safeUrl = String(url || '/').trim() || '/';
    const link = safeUrl.startsWith('http') ? safeUrl : `https://5k.lavueltaverde.es${safeUrl.startsWith('/') ? '' : '/'}${safeUrl}`;
    const htmlBody = escHtml(safeBody).replace(/\n/g, '<br>');
    const html = `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#142018">
      <h2 style="margin:0 0 12px;color:#1f5d3a">5K La Vuelta Verde</h2>
      <p style="margin:0 0 16px;white-space:normal">${htmlBody}</p>
      <p style="margin:0 0 20px"><a href="${escHtml(link)}" style="display:inline-block;padding:10px 16px;background:#1f7a45;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">Abrir 5K La Vuelta Verde</a></p>
      <p style="margin:0;font-size:12px;color:#66756d">Has recibido este correo porque tienes cuenta en 5K La Vuelta Verde.</p>
    </div>`;
    const text = `${safeSubject}\n\n${safeBody}\n\nAbrir: ${link}`;
    return { subject: safeSubject, html, text };
  }
  // Combined news publish: send the same notice by push and/or email after
  // the post is created. Best effort; failures are recorded in the audit log
  // and never undo the published post. One audit entry per channel, linked by
  // metadata.newsPostId so the unified history can group them.
  async function notifyNewsPost(post, data = {}, req = {}) {
    const env = process.env;
    const courseSlug = post.courseSlug || data.courseSlug || 'ciudad-real-playa-park';
    const audience = data.audience || 'all';
    const audienceBase = { audience, courseSlug, date: data.date };
    const actorRunnerId = req.fivekField?.runnerId || '';
    const title = String(post.title || '').slice(0, 120);
    const bodyText = String(post.body || post.title || '').slice(0, 500);
    let push = null;
    if (data.notifyPush) {
      try {
        const { recipientIds, tokens: list, webSubs } = await resolveAdminPush(audienceBase);
        let sent = 0;
        let failed = 0;
        let androidSent = 0;
        let webSent = 0;
        const errors = [];
        const hasDevices = list.length + webSubs.length > 0 && !(Array.isArray(recipientIds) && !recipientIds.length);
        if (hasDevices) {
          if (list.length) {
            const result = await sendPush(list, { title, body: bodyText, data: { url: '/news', type: 'news' } }, env);
            if (result?.invalidTokens?.length) await pushTokensRepo.deleteByTokens(result.invalidTokens).catch(() => {});
            androidSent = result?.sent ?? 0;
            sent += androidSent;
            failed += result?.failed ?? 0;
            if (result?.error) errors.push(`Android:${result.error}`);
            if (Array.isArray(result?.errors)) errors.push(...result.errors.map((e) => `Android:${e}`));
          }
          if (webSubs.length) {
            const wresult = await sendWebPush(webSubs, { title, body: bodyText, url: '/news' }, env);
            if (wresult?.invalidEndpoints?.length) await webPushSubsRepo.deleteByEndpoints(wresult.invalidEndpoints).catch(() => {});
            webSent = wresult?.sent ?? 0;
            sent += webSent;
            failed += wresult?.failed ?? 0;
            if (wresult?.error) errors.push(`Web:${wresult.error}`);
            if (Array.isArray(wresult?.errors)) errors.push(...wresult.errors.map((e) => `Web:${e}`));
          }
        }
        push = {
          sent, failed,
          devices: list.length + webSubs.length,
          androidDevices: list.length,
          webDevices: webSubs.length,
          androidSent, webSent,
          recipients: recipientIds?.length ?? null,
          errors,
        };
        try {
          await auditRepo.createLog({
            actorType: 'admin',
            actorRunnerId,
            action: 'admin.notify_push',
            targetType: 'news_post',
            targetId: String(post._id),
            summary: `Push (noticia): ${sent} de ${push.devices} dispositivo(s) enviados${failed ? `, ${failed} fallo(s)` : ''}`.slice(0, 200),
            metadata: { automatic: true, context: 'news', newsPostId: String(post._id), title, sent, failed, devices: push.devices, androidDevices: push.androidDevices, webDevices: push.webDevices, androidSent, webSent, errors, audience, recipients: push.recipients, courseSlug },
          });
        } catch { /* ignore audit errors */ }
      } catch {
        push = { sent: 0, failed: 0, devices: 0, errors: ['PUSH_SEND_FAILED'] };
      }
    }
    let email = null;
    if (data.notifyEmail) {
      try {
        const recipients = await resolveAdminEmailRecipients(audienceBase);
        const msg = buildAdminCustomEmail({ subject: title || post.title, body: String(post.body || '').slice(0, 5000), url: '/news' });
        let sent = 0;
        let failed = 0;
        for (const u of recipients) {
          const result = await sendEmailMessage({ to: u.email, ...msg }).catch(() => ({ sent: false }));
          if (result?.sent !== false) sent += 1; else failed += 1;
        }
        email = { sent, failed, recipients: recipients.length };
        try {
          await auditRepo.createLog({
            actorType: 'admin',
            actorRunnerId,
            action: 'admin.notify_email',
            targetType: 'news_post',
            targetId: String(post._id),
            summary: `Email (noticia): ${sent}/${recipients.length} enviado(s)${failed ? `, ${failed} fallo(s)` : ''}`.slice(0, 200),
            metadata: { automatic: true, context: 'news', newsPostId: String(post._id), subject: msg.subject, sent, failed, recipients: recipients.length, audience, courseSlug },
          });
        } catch { /* ignore audit errors */ }
      } catch {
        email = { sent: 0, failed: 0, recipients: 0 };
      }
    }
    return { push, email };
  }

  router.post('/admin/notify-email/preview', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsed = adminEmailSchema.partial({ subject: true, body: true }).safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    if (parsed.data.audience === 'user' && !String(parsed.data.user || '').trim()) return res.status(400).json({ ok: false, error: 'USER_REQUIRED' });
    if (parsed.data.audience === 'date' && !parsed.data.date) return res.status(400).json({ ok: false, error: 'DATE_REQUIRED' });
    try {
      const recipients = await resolveAdminEmailRecipients(parsed.data);
      return res.json({ ok: true, recipients: recipients.length });
    } catch {
      return res.status(500).json({ ok: false, error: 'EMAIL_PREVIEW_FAILED' });
    }
  });
  router.post('/admin/notify-email', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const parsed = adminEmailSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    if (parsed.data.audience === 'user' && !String(parsed.data.user || '').trim()) return res.status(400).json({ ok: false, error: 'USER_REQUIRED' });
    if (parsed.data.audience === 'date' && !parsed.data.date) return res.status(400).json({ ok: false, error: 'DATE_REQUIRED' });
    try {
      const scheduledAt = String(parsed.data.scheduledAt || '').trim();
      if (scheduledAt) {
        const when = new Date(scheduledAt);
        if (!Number.isNaN(when.getTime()) && when.getTime() > Date.now() + 30_000) {
          const db = getFiveKDb();
          if (db) {
            await db.collection('fivek_verde_scheduled_comms').insertOne({
              kind: 'email',
              payload: { ...parsed.data, scheduledAt: when.toISOString() },
              scheduledAt: when,
              status: 'pending',
              createdAt: new Date(),
              createdBy: req.fivekField?.runnerId || '',
            });
            return res.json({ ok: true, scheduled: true, scheduledAt: when.toISOString() });
          }
        }
      }
      const recipients = await resolveAdminEmailRecipients(parsed.data);
      if (!recipients.length) return res.json({ ok: true, sent: 0, failed: 0, recipients: 0 });
      const msg = buildAdminCustomEmail(parsed.data);
      let sent = 0;
      let failed = 0;
      for (const u of recipients) {
        const result = await sendEmailMessage({ to: u.email, ...msg }).catch(() => ({ sent: false }));
        if (result?.sent !== false) sent += 1; else failed += 1;
      }
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'admin.notify_email',
          targetType: 'email',
          summary: `Email: ${sent}/${recipients.length} enviado(s)${failed ? `, ${failed} fallo(s)` : ''} · ${parsed.data.audience}`,
          metadata: { sent, failed, recipients: recipients.length, audience: parsed.data.audience, subject: msg.subject },
        });
      } catch { /* ignore */ }
      return res.json({ ok: true, sent, failed, recipients: recipients.length });
    } catch {
      return res.status(500).json({ ok: false, error: 'EMAIL_SEND_FAILED' });
    }
  });

  const messageTemplateUpdateSchema = z.object({
    subject: z.string().trim().max(200).optional(),
    title: z.string().trim().max(200).optional(),
    body: z.string().trim().max(10000).optional(),
    enabled: z.boolean().optional(),
    fallbackEmail: z.boolean().optional(),
  });

  router.get('/admin/message-templates', requireAdminFieldAuth, adminReadLimit, async (_req, res) => {
    try {
      const overrides = await messageTemplatesRepo.listAll().catch(() => []);
      const byKey = new Map((overrides || []).map((r) => [r.key, r]));
      const templates = MESSAGE_TEMPLATE_DEFS.map((def) => resolveTemplate(def, byKey.get(def.key) || null));
      return res.json({ ok: true, templates });
    } catch {
      return res.status(500).json({ ok: false, error: 'MESSAGE_TEMPLATES_LIST_FAILED' });
    }
  });

  router.put('/admin/message-templates/:key', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const key = String(req.params.key || '').trim();
    const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get(key);
    if (!def) return res.status(404).json({ ok: false, error: 'TEMPLATE_NOT_FOUND' });
    const parsed = messageTemplateUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const saved = await messageTemplatesRepo.upsert(key, {
        ...parsed.data,
        channel: def.channel,
        updatedByRunnerId: req.fivekField?.runnerId || '',
      });
      return res.json({ ok: true, template: resolveTemplate(def, saved) });
    } catch {
      return res.status(500).json({ ok: false, error: 'MESSAGE_TEMPLATE_SAVE_FAILED' });
    }
  });

  router.delete('/admin/message-templates/:key', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const key = String(req.params.key || '').trim();
    const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get(key);
    if (!def) return res.status(404).json({ ok: false, error: 'TEMPLATE_NOT_FOUND' });
    try {
      await messageTemplatesRepo.deleteByKey(key);
      return res.json({ ok: true, template: resolveTemplate(def, null) });
    } catch {
      return res.status(500).json({ ok: false, error: 'MESSAGE_TEMPLATE_RESET_FAILED' });
    }
  });

  // Public (non-sensitive): banner/action template config for home-page banners.
  router.get('/banner-templates', async (_req, res) => {
    try {
      const keys = ['home.event_status_banner', 'home.volunteer_request_banner', 'home.club_verification_banner'];
      const overrides = await messageTemplatesRepo.listAll().catch(() => []);
      const byKey = new Map((overrides || []).map((r) => [r.key, r]));
      const templates = keys.map((key) => {
        const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get(key);
        if (!def) return null;
        return resolveTemplate(def, byKey.get(def.key) || null);
      }).filter(Boolean);
      return res.json({ ok: true, templates });
    } catch {
      return res.status(500).json({ ok: false, error: 'BANNER_TEMPLATES_FAILED' });
    }
  });

  router.get('/admin/backup', requireAdminFieldAuth, adminReadLimit, async (req, res) => {
    try {
      const db = getFiveKDb();
      if (!db) return res.status(503).json({ ok: false, error: 'DB_NOT_READY' });
      // Rate-limit keys contain client IPs and are ephemeral, so they are not exported.
      const names = ['fivek_verde_users', 'fivek_verde_events', 'fivek_verde_event_statuses', 'fivek_verde_news_posts', 'fivek_verde_site_status', 'fivek_verde_volunteers', 'fivek_verde_volunteer_roster', 'fivek_verde_audit_logs', 'fivek_verde_message_templates'];
      const out = { exportedAt: new Date().toISOString(), app: '5k-la-vuelta-verde', collections: {} };
      for (const name of names) {
        const docs = await db.collection(name).find({}).toArray();
        out.collections[name] = docs.map((doc) => {
          const d = { ...doc };
          if (name === 'fivek_verde_users') {
            delete d.passwordHash;
            delete d.resetPasswordTokenHash;
            delete d.resetPasswordExpiresAt;
            delete d.emailVerificationTokenHash;
            delete d.emailVerificationExpiresAt;
          }
          return d;
        });
      }
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="5k-la-vuelta-verde-backup-${stamp}.json"`);
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'admin.backup_export',
          targetType: 'backup',
          targetId: stamp,
          summary: 'Admin exported 5K backup JSON',
          metadata: { collections: Object.keys(out.collections) },
        });
      } catch { /* ignore */ }
      return res.status(200).send(JSON.stringify(out, null, 2));
    } catch {
      logFiveKEvent('admin.backup_failed', { code: 'BACKUP_FAILED' });
      return res.status(500).json({ ok: false, error: 'BACKUP_FAILED' });
    }
  });

  router.post('/admin/backup/full', requireAdminFieldAuth, adminReadLimit, async (req, res) => {
    const auth = readRestoreAuth(req);
    if (!auth.password) {
      return res.status(400).json({ ok: false, error: 'BACKUP_PASSWORD_REQUIRED' });
    }
    try {
      const admin = await usersRepo.findByNormalizedRunnerIdWithPassword(String(req.fivekField?.runnerId || '').toLowerCase());
      const passwordOk = Boolean(admin?.isAdmin && admin?.passwordHash && await bcrypt.compare(auth.password, String(admin.passwordHash)));
      if (!passwordOk) {
        logFiveKEvent('admin.backup_full_password_failed', { code: 'BACKUP_PASSWORD_INVALID' });
        return res.status(403).json({ ok: false, error: 'BACKUP_PASSWORD_INVALID' });
      }
    } catch {
      logFiveKEvent('admin.backup_full_auth_failed', { code: 'BACKUP_FAILED' });
      return res.status(500).json({ ok: false, error: 'BACKUP_FAILED' });
    }
    try {
      const db = getFiveKDb();
      if (!db) return res.status(503).json({ ok: false, error: 'DB_NOT_READY' });
      const names = ['fivek_verde_users', 'fivek_verde_events', 'fivek_verde_event_statuses', 'fivek_verde_news_posts', 'fivek_verde_site_status', 'fivek_verde_volunteers', 'fivek_verde_volunteer_roster', 'fivek_verde_audit_logs', 'fivek_verde_integration_keys', 'fivek_verde_message_templates'];
      const out = { exportedAt: new Date().toISOString(), app: '5k-la-vuelta-verde', format: 'ejson', collections: {} };
      for (const name of names) {
        const docs = await db.collection(name).find({}).toArray();
        out.collections[name] = docs;
      }
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="5k-la-vuelta-verde-full-backup-${stamp}.json"`);
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'admin.backup_export_full',
          targetType: 'backup',
          targetId: stamp,
          summary: 'Admin exported full 5K backup JSON',
          metadata: { collections: Object.keys(out.collections) },
        });
      } catch { /* ignore */ }
      return res.status(200).send(EJSON.stringify(out, undefined, 2, { relaxed: false }));
    } catch {
      logFiveKEvent('admin.backup_full_failed', { code: 'BACKUP_FAILED' });
      return res.status(500).json({ ok: false, error: 'BACKUP_FAILED' });
    }
  });

  function readRestoreAuth(req) {
    const raw = String(req.headers['x-5k-restore-auth'] || '').trim();
    if (!raw || raw.length > 4096) return {};
    try {
      const data = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
      return { confirmation: String(data?.confirmation || ''), password: String(data?.password || '') };
    } catch {
      return {};
    }
  }

  // Full database restore. Requires an admin session, the exact confirmation
  // phrase, the admin's current password, and a full backup from backup-mongo.mjs.
  router.post('/admin/restore', requireAdminFieldAuth, adminRestoreLimit, async (req, res) => {
    const auth = readRestoreAuth(req);
    if (auth.confirmation.trim() !== RESTORE_CONFIRMATION_PHRASE) {
      return res.status(400).json({ ok: false, error: 'RESTORE_CONFIRMATION_REQUIRED' });
    }
    if (!auth.password) {
      return res.status(400).json({ ok: false, error: 'RESTORE_PASSWORD_REQUIRED' });
    }
    try {
      const admin = await usersRepo.findByNormalizedRunnerIdWithPassword(String(req.fivekField?.runnerId || '').toLowerCase());
      const passwordOk = Boolean(admin?.isAdmin && admin?.passwordHash && await bcrypt.compare(auth.password, String(admin.passwordHash)));
      if (!passwordOk) {
        logFiveKEvent('admin.restore_password_failed', { code: 'RESTORE_PASSWORD_INVALID' });
        return res.status(403).json({ ok: false, error: 'RESTORE_PASSWORD_INVALID' });
      }
    } catch {
      logFiveKEvent('admin.restore_auth_failed', { code: 'RESTORE_AUTH_FAILED' });
      return res.status(500).json({ ok: false, error: 'RESTORE_FAILED' });
    }
    const db = getFiveKDb();
    if (!db) return res.status(503).json({ ok: false, error: 'DB_NOT_READY' });
    const buffer = Buffer.isBuffer(req.body) ? req.body : null;
    let parsed;
    try {
      parsed = parseFiveKBackup(buffer);
    } catch (err) {
      const code = String(err?.code || '');
      if (code.startsWith('RESTORE_')) return res.status(400).json({ ok: false, error: code });
      return res.status(400).json({ ok: false, error: 'RESTORE_INVALID_BACKUP' });
    }
    const dryRun = String(req.headers['x-5k-restore-dry-run'] || '') === '1';
    const summary = summarizeFiveKBackup(parsed);
    if (!dryRun) {
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'admin.database_restore_started',
          targetType: 'backup',
          targetId: summary.exportedAt || '',
          summary: `Admin started database restore (${summary.totalDocs} docs, ${Object.keys(summary.collections).length} collections)`,
          metadata: { collections: summary.collections, totalDocs: summary.totalDocs },
        });
      } catch { /* ignore audit failure */ }
    }
    try {
      const result = await restoreFiveKBackup(db, parsed, { dryRun });
      if (!dryRun) {
        try {
          await auditRepo.createLog({
            actorType: 'admin',
            actorRunnerId: req.fivekField?.runnerId || '',
            action: 'admin.database_restore',
            targetType: 'backup',
            targetId: result.exportedAt || '',
            summary: `Admin restored database from backup (${result.totalDocs} docs, ${Object.keys(result.collections).length} collections)`,
            metadata: { collections: result.collections, totalDocs: result.totalDocs },
          });
        } catch { /* ignore audit failure after restore */ }
      }
      return res.json({ ok: true, dryRun: result.dryRun, exportedAt: result.exportedAt, collections: result.collections, totalDocs: result.totalDocs });
    } catch (err) {
      logFiveKEvent('admin.restore_failed', { code: String(err?.code || 'RESTORE_FAILED') });
      return res.status(500).json({ ok: false, error: 'RESTORE_FAILED' });
    }
  });

  router.get('/admin/event-status-history', requireRaceDirectorFieldAuth, adminReadLimit, async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const limit = Math.max(1, Math.min(100, Number(req.query?.limit) || 30));
      const logs = await auditRepo.listEventStatusHistory({ courseSlug, limit });
      const validDate = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? String(value) : null);
      return res.json({
        ok: true,
        history: logs.map((log) => {
          const eventDate = validDate(log.metadata?.eventDate);
          const state = String(log.metadata?.state || '');
          const [yyyy, mm, dd] = (eventDate || '').split('-');
          const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : '';
          const fallbackMessage = state === 'normal'
            ? ''
            : state === 'cancelled'
              ? `La quedada del ${dateLabel} está cancelada.`
              : `La quedada del ${dateLabel} tiene un aviso.`;
          return {
            id: String(log._id || ''),
            createdAt: log.createdAt || null,
            eventDate,
            editionNumber: log.metadata?.editionNumber ?? null,
            state,
            message: String(log.metadata?.message || fallbackMessage || ''),
            actorRunnerId: log.actorRunnerId || log.metadata?.actorLabel || (log.actorType === 'system' ? 'Sistema' : 'Admin'),
          };
        }),
      });
    } catch {
      logFiveKEvent('admin.event_status_history_failed', { code: 'EVENT_STATUS_HISTORY_FAILED' });
      return res.status(500).json({ ok: false, error: 'EVENT_STATUS_HISTORY_FAILED' });
    }
  });

  router.delete('/admin/event-status-history/:id', requireAdminFieldAuth, adminLimit, async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^[a-fA-F0-9]{24}$/.test(id)) return res.status(400).json({ ok: false, error: 'INVALID_ID' });
    try {
      const result = await auditRepo.deleteEventStatusHistoryById(id);
      if (!result?.deletedCount) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: 'event.status_history_delete',
          targetType: 'event_status',
          targetId: id,
          summary: `Admin deleted status history entry ${id}`,
          metadata: {},
        });
      } catch { /* ignore */ }
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'EVENT_STATUS_HISTORY_DELETE_FAILED' });
    }
  });

  router.get('/admin/audit-logs', requireAdminFieldAuth, adminReadLimit, async (req, res) => {
    const parsed = auditQuerySchema.safeParse(req.query || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_QUERY' });
    try {
      const logs = await auditRepo.listRecent(parsed.data.limit);
      const validDate = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? String(value) : null);
      const missingEditions = [...new Set(logs
        .filter((log) => log.targetType === 'event' && /^\d+$/.test(String(log.targetId || '')) && !validDate(log.metadata?.eventDate))
        .map((log) => Number(log.targetId)))];
      const events = missingEditions.length
        ? await Promise.all(missingEditions.map((edition) => eventsRepo.findByEditionNumberLean(edition).catch(() => null)))
        : [];
      const dateByEdition = new Map(events.filter(Boolean).map((ev) => [Number(ev.editionNumber), new Date(ev.date).toISOString().slice(0, 10)]));
      return res.json({
        ok: true,
        logs: logs.map((log) => {
          const eventDate = validDate(log.metadata?.eventDate)
            || (log.targetType === 'event' ? dateByEdition.get(Number(log.targetId)) : null);
          return {
            id: String(log._id || ''),
            createdAt: log.createdAt || null,
            actorType: log.actorType || '',
            actorRunnerId: log.actorRunnerId || '',
            action: log.action || '',
            targetType: log.targetType || '',
            targetId: log.targetId || '',
            summary: log.summary || '',
            metadata: log.metadata || {},
            eventDate: eventDate || null,
            url: eventDate ? `/results/${eventDate}/` : null,
          };
        }),
      });
    } catch {
      logFiveKEvent('admin.audit_failed', { code: 'AUDIT_LOGS_FAILED' });
      return res.status(500).json({ ok: false, error: 'AUDIT_LOGS_FAILED' });
    }
  });

  // Unified communication history: news, status changes, push and email in one
  // list. Race directors see news + status; admins also see push/email.
  router.get('/admin/communication-history', requireRaceDirectorFieldAuth, adminReadLimit, async (req, res) => {
    const parsed = communicationHistoryQuerySchema.safeParse(req.query || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_QUERY' });
    try {
      const isAdmin = String(req.fivekField?.scope || '') === 'admin';
      const allowed = isAdmin ? ['news', 'status', 'push', 'email'] : ['news', 'status'];
      const requested = parsed.data.category || 'all';
      const categories = requested === 'all' ? allowed : (allowed.includes(requested) ? [requested] : []);
      const limit = parsed.data.limit || 50;
      if (!categories.length) return res.json({ ok: true, logs: [], hasMore: false, nextBefore: null });
      const rows = await auditRepo.listCommunicationHistory({ categories, limit, before: parsed.data.before || null });
      const hasMore = rows.length > limit;
      const validDate = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? String(value) : null);
      const logs = rows.slice(0, limit).map((log) => {
        const eventDate = validDate(log.metadata?.eventDate);
        const category = communicationCategoryFor(log.action) || '';
        return {
          id: String(log._id || ''),
          createdAt: log.createdAt || null,
          actorType: log.actorType || '',
          actorRunnerId: log.actorRunnerId || '',
          action: log.action || '',
          targetType: log.targetType || '',
          targetId: log.targetId || '',
          summary: log.summary || '',
          metadata: log.metadata || {},
          category,
          eventDate,
          url: eventDate && (category === 'status' || log.targetType === 'event') ? `/results/${eventDate}/` : null,
        };
      });
      res.set('Cache-Control', 'no-store');
      return res.json({ ok: true, logs, hasMore, nextBefore: hasMore && logs.length ? logs[logs.length - 1].createdAt : null });
    } catch {
      logFiveKEvent('admin.communication_history_failed', { code: 'COMMUNICATION_HISTORY_FAILED' });
      return res.status(500).json({ ok: false, error: 'COMMUNICATION_HISTORY_FAILED' });
    }
  });

  router.get('/admin/users/:runnerId/access', requireAdminFieldAuth, adminLimit, async (req, res) => {
    try {
      const runnerId = String(req.params.runnerId || '').trim().toLowerCase();
      if (!runnerId) return res.status(400).json({ ok: false, error: 'INVALID_RUNNER_ID' });
      const user = await usersRepo.findByNormalizedRunnerId(runnerId, { runnerId: 1, isVolunteer: 1, isRaceDirector: 1, isAdmin: 1 });
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return res.json({ ok: true, user: { runnerId: user.runnerId, isVolunteer: !!user.isVolunteer, isRaceDirector: !!user.isRaceDirector, isAdmin: !!user.isAdmin } });
    } catch {
      return res.status(500).json({ ok: false, error: 'ACCESS_LOOKUP_FAILED' });
    }
  });

  router.put('/admin/users/:runnerId/volunteer-access', requireAdminFieldAuth, adminLimit, async (req, res) => {
    try {
      const runnerId = String(req.params.runnerId || '').trim().toLowerCase();
      if (!runnerId) return res.status(400).json({ ok: false, error: 'INVALID_RUNNER_ID' });
      const isVolunteer = req.body?.isVolunteer === true;
      const user = await usersRepo.setVolunteerAccess(runnerId, isVolunteer);
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: isVolunteer ? 'access.volunteer_grant' : 'access.volunteer_revoke',
          targetType: 'user',
          targetId: runnerId,
          summary: `Admin ${isVolunteer ? 'granted' : 'revoked'} volunteer access for ${user.runnerId}`,
          metadata: { runnerId: user.runnerId || runnerId, role: 'volunteer', granted: isVolunteer },
        });
      } catch { /* ignore audit errors */ }
      return res.json({ ok: true, user: { runnerId: user.runnerId, isVolunteer: !!user.isVolunteer, isRaceDirector: !!user.isRaceDirector, isAdmin: !!user.isAdmin } });
    } catch {
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_ACCESS_UPDATE_FAILED' });
    }
  });

  router.put('/admin/users/:runnerId/race-director-access', requireAdminFieldAuth, adminLimit, async (req, res) => {
    try {
      const runnerId = String(req.params.runnerId || '').trim().toLowerCase();
      if (!runnerId) return res.status(400).json({ ok: false, error: 'INVALID_RUNNER_ID' });
      const isRaceDirector = req.body?.isRaceDirector === true;
      const user = await usersRepo.setRaceDirectorAccess(runnerId, isRaceDirector);
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: isRaceDirector ? 'access.race_director_grant' : 'access.race_director_revoke',
          targetType: 'user',
          targetId: runnerId,
          summary: `Admin ${isRaceDirector ? 'granted' : 'revoked'} race director access for ${user.runnerId}`,
          metadata: { runnerId: user.runnerId || runnerId, role: 'race_director', granted: isRaceDirector },
        });
      } catch { /* ignore audit errors */ }
      return res.json({ ok: true, user: { runnerId: user.runnerId, isVolunteer: !!user.isVolunteer, isRaceDirector: !!user.isRaceDirector, isAdmin: !!user.isAdmin } });
    } catch {
      return res.status(500).json({ ok: false, error: 'RACE_DIRECTOR_ACCESS_UPDATE_FAILED' });
    }
  });

  router.put('/admin/users/:runnerId/admin-access', requireAdminFieldAuth, adminLimit, async (req, res) => {
    try {
      const runnerId = String(req.params.runnerId || '').trim().toLowerCase();
      if (!runnerId) return res.status(400).json({ ok: false, error: 'INVALID_RUNNER_ID' });
      const isAdmin = req.body?.isAdmin === true;
      const user = await usersRepo.setAdminAccess(runnerId, isAdmin);
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      try {
        await auditRepo.createLog({
          actorType: 'admin',
          actorRunnerId: req.fivekField?.runnerId || '',
          action: isAdmin ? 'access.admin_grant' : 'access.admin_revoke',
          targetType: 'user',
          targetId: runnerId,
          summary: `Admin ${isAdmin ? 'granted' : 'revoked'} admin access for ${user.runnerId}`,
          metadata: { runnerId: user.runnerId || runnerId, role: 'admin', granted: isAdmin },
        });
      } catch { /* ignore audit errors */ }
      return res.json({ ok: true, user: { runnerId: user.runnerId, isVolunteer: !!user.isVolunteer, isRaceDirector: !!user.isRaceDirector, isAdmin: !!user.isAdmin } });
    } catch {
      return res.status(500).json({ ok: false, error: 'ADMIN_ACCESS_UPDATE_FAILED' });
    }
  });

  return router;
}
