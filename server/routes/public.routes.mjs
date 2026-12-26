import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { eventsRepo } from '../repositories/events.repo.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';
import { createSimpleRateLimit } from '../middleware/rate-limit.mjs';
import { createRateLimitStore } from '../middleware/rate-limit-store.mjs';
import { logFiveKEvent } from '../services/log.service.mjs';
import { loadCourses } from '../services/courses.service.mjs';
import { verifyTurnstileToken } from '../services/turnstile.service.mjs';
import { courseConfigSchema } from '../schemas/course-config.schemas.mjs';
import { nextMilestone, milestone, volunteerMilestone, nextVolunteerMilestone } from '../services/stats.service.mjs';
import { buildRunnerStats } from '../services/runner-stats.service.mjs';
import { googleAuthClientId } from '../services/google-auth.service.mjs';
import { isValidCalendarDate } from '../schemas/sync.schemas.mjs';
import { newsRepo } from '../repositories/news.repo.mjs';
import { volunteerRosterRepo } from '../repositories/volunteer-roster.repo.mjs';
import { simulatedCoursesRepo } from '../repositories/simulated-courses.repo.mjs';
import { buildRosterDates } from '../services/volunteer-roster.service.mjs';
import { FiveKVerdeEventStatus } from '../models/FiveKVerdeEventStatus.mjs';
import { getFiveKReadyState } from '../db.mjs';
import { publicApiCache } from '../services/cache.service.mjs';
import { MIN_CLIENT_VERSION, RECOMMENDED_CLIENT_VERSION } from '../app-version.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const courseConfigPath = path.resolve(__dirname, '../../data/course-config.json');
let courseRawCache = { mtimeMs: -1, data: null };

function loadCourseConfigRaw() {
  try {
    const mtimeMs = fs.statSync(courseConfigPath).mtimeMs;
    if (courseRawCache.mtimeMs === mtimeMs) return courseRawCache.data;
    const data = JSON.parse(fs.readFileSync(courseConfigPath, 'utf8'));
    courseRawCache = { mtimeMs, data };
    return data;
  } catch {
    return null;
  }
}

function normalizeCourseConfig(raw) {
  if (!raw) return { course: {}, safety: {}, map: {}, description: {}, facilities: {}, gettingThere: {}, postRunCoffee: {}, footer: { sponsors: [], social: {} } };
  // Multi-course shape: { defaultCourseSlug, courses: [ ...courseConfig ] }
  if (Array.isArray(raw.courses)) {
    const def = raw.defaultCourseSlug || raw.courses[0]?.course?.slug || 'ciudad-real-playa-park';
    return { ...raw, defaultCourseSlug: def };
  }
  // Legacy single-course shape
  const parsed = courseConfigSchema.safeParse(raw);
  const one = parsed.success ? parsed.data : raw;
  const slug = one?.course?.slug || 'ciudad-real-playa-park';
  return { defaultCourseSlug: slug, courses: [one] };
}

function listCourseConfigs() {
  const norm = normalizeCourseConfig(loadCourseConfigRaw());
  return { defaultCourseSlug: norm.defaultCourseSlug, courses: Array.isArray(norm.courses) ? norm.courses : [] };
}

function setPublicCache(res) {
  // Always revalidate with the server. Server-side publicApiCache and the
  // service worker cache keep the fast path; HTTP max-age made updates look stale.
  res.set('Cache-Control', 'no-cache');
}

function loadCourseConfig(slug = '') {
  const { defaultCourseSlug, courses } = listCourseConfigs();
  const wanted = String(slug || '').trim().toLowerCase();
  if (!wanted) {
    return courses.find((c) => String(c?.course?.slug || '').toLowerCase() === String(defaultCourseSlug).toLowerCase()) || courses[0] || { course: {}, safety: {}, map: {}, description: {}, facilities: {}, gettingThere: {}, postRunCoffee: {}, footer: { sponsors: [], social: {} } };
  }
  return courses.find((c) => String(c?.course?.slug || '').toLowerCase() === wanted) || null;
}

export async function eventDto(ev) {
  if (!ev) return null;
  const finishers = Array.isArray(ev.finishers) ? ev.finishers : [];
  const male = finishers.find((f) => f.genderSnapshot === 'Male' && f.genderPosition === 1);
  const female = finishers.find((f) => f.genderSnapshot === 'Female' && f.genderPosition === 1);
  const ids = [...new Set([male?.runnerIdSnapshot, female?.runnerIdSnapshot].map((r) => String(r || '').trim()).filter((r) => r && r !== 'Unknown'))];
  const userMap = new Map();
  if (ids.length) {
    const users = await usersRepo.findByNormalizedRunnerIds(ids.map((r) => r.toLowerCase()), { runnerId: 1, firstName: 1, lastName: 1, showFullName: 1 }).catch(() => []);
    for (const u of users || []) userMap.set(String(u.runnerId || '').toLowerCase(), u);
  }
  const resolveName = (f) => {
    if (!f) return null;
    const rid = String(f.runnerIdSnapshot || '').trim();
    const u = rid ? userMap.get(rid.toLowerCase()) : null;
    if (u) {
      const full = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
      if (u.showFullName && full) return full;
      return `@${u.runnerId}`;
    }
    return f.displayNameSnapshot;
  };
  return {
    editionNumber: ev.editionNumber,
    courseSlug: ev.courseSlug || 'ciudad-real-playa-park',
    date: ev.date,
    timezone: ev.timezone || 'Europe/Madrid',
    locationName: ev.locationName || '5K La Vuelta Verde',
    distanceKm: ev.distanceKm || 5,
    volunteersCount: ev.volunteersCount || 0,
    finishersCount: finishers.length,
    maleFirstFinisher: male ? { name: resolveName(male), timeSeconds: male.timeSeconds } : null,
    femaleFirstFinisher: female ? { name: resolveName(female), timeSeconds: female.timeSeconds } : null,
    publicStatus: ev.publicStatus || 'normal',
    publicStatusMessage: ev.publicStatusMessage || '',
    simulated: !!ev.simulated,
  };
}

export async function eventDetailDto(ev) {
  if (!ev) return null;
  const volList = (Array.isArray(ev.volunteers) ? ev.volunteers : [])
    .map((v) => ({ runnerId: String(v?.runnerId || '').trim(), name: String(v?.name || '').trim(), role: String(v?.role || 'Voluntario').trim() || 'Voluntario' }))
    .filter((v) => v.runnerId || v.name);
  const finisherRunnerIds = (Array.isArray(ev.finishers) ? ev.finishers : [])
    .map((f) => String(f?.runnerIdSnapshot || '').trim())
    .filter((r) => r && r !== 'Unknown');
  const userMap = new Map();
  const idList = [...volList.filter((v) => v.runnerId), ...finisherRunnerIds.map((r) => ({ runnerId: r }))];
  const uniqueIds = [...new Set(idList.map((v) => String(v.runnerId || '').trim().toLowerCase()).filter(Boolean))];
  if (uniqueIds.length) {
    const users = await usersRepo.findByNormalizedRunnerIds(uniqueIds, { runnerId: 1, firstName: 1, lastName: 1, showFullName: 1 }).catch(() => []);
    for (const u of users || []) userMap.set(String(u.runnerId || '').toLowerCase(), u);
  }
  const volunteerCounts = new Map();
  await Promise.all(idList.map(async (v) => {
    const key = v.runnerId.toLowerCase();
    if (volunteerCounts.has(key)) return;
    try {
      const events = await eventsRepo.findByVolunteerRunnerId(v.runnerId);
      volunteerCounts.set(key, Array.isArray(events) ? events.length : 0);
    } catch {
      volunteerCounts.set(key, 0);
    }
  }));
  const volunteers = volList.map((v) => {
    if (!v.runnerId) {
      return {
        runnerId: '',
        displayName: v.name || 'Voluntario',
        role: v.role,
        volunteerCount: 0,
        volunteerMilestone: null,
      };
    }
    const u = userMap.get(v.runnerId.toLowerCase());
    const full = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
    const volunteerCount = volunteerCounts.get(v.runnerId.toLowerCase()) || 0;
    return {
      runnerId: v.runnerId,
      displayName: (u?.showFullName && full) ? full : `@${v.runnerId}`,
      role: v.role,
      volunteerCount,
      volunteerMilestone: volunteerMilestone(volunteerCount),
    };
  });
  return {
    ...await eventDto(ev),
    notes: ev.notes || '',
    volunteers,
    finishers: (ev.finishers || []).map((f) => ({
      position: f.position,
      isUnknown: !!f.isUnknown,
      runnerId: f.runnerIdSnapshot === 'Unknown' ? null : f.runnerIdSnapshot,
      displayName: (() => {
        const rid = String(f.runnerIdSnapshot || '').trim();
        const u = rid ? userMap.get(rid.toLowerCase()) : null;
        if (u) {
          const full = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
          if (u.showFullName && full) return full;
          return `@${u.runnerId}`;
        }
        return f.displayNameSnapshot;
      })(),
      gender: f.genderSnapshot || '',
      genderPosition: f.genderPosition,
      genderTotal: f.genderTotal,
      ageGroup: f.ageGroupSnapshot || '',
      ageGrade: f.ageGrade,
      club: f.clubSnapshot || '',
      timeSeconds: f.timeSeconds,
      paceSecondsPerKm: f.paceSecondsPerKm,
      isPB: !!f.isPB,
      isFirstTimer: !!f.isFirstTimer || Number(f.userTotalRunsAtEvent) === 1,
      userCurrentPBSeconds: f.userCurrentPBSeconds,
      userTotalRunsAtEvent: f.userTotalRunsAtEvent || 0,
    })),
  };
}

export async function eventWithDateStatus(ev) {
  if (!ev) return ev;
  const date = new Date(ev.date).toISOString().slice(0, 10);
  const courseSlug = String(ev.courseSlug || 'ciudad-real-playa-park').toLowerCase();
  const record = await FiveKVerdeEventStatus.findOne({ courseSlug, eventDate: date }).lean().catch(() => null);
  const eventState = ev.publicStatus && ev.publicStatus !== 'normal' ? ev.publicStatus : '';
  const state = eventState || record?.state || 'normal';
  const message = eventState ? (ev.publicStatusMessage || '') : (record?.state && record.state !== 'normal' ? (record.message || '') : '');
  return { ...ev, publicStatus: state, publicStatusMessage: state === 'normal' ? '' : message };
}

export function runnerDto(u) {
  if (!u) return null;
  const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
  return {
    runnerId: u.runnerId,
    displayName: (u.showFullName && fullName) ? fullName : `@${u.runnerId}`,
    club: u.club || '',
    totalRuns: u.totalRuns || 0,
    pbSeconds: u.pbSeconds ?? null,
    pbEventNumber: u.pbEventNumber ?? null,
    bestPosition: u.bestPosition ?? null,
    bestAgeGrade: u.bestAgeGrade ?? null,
    milestone: milestone(u.totalRuns || 0),
    nextMilestone: nextMilestone(u.totalRuns || 0),
    volunteerCount: u.volunteerCount || 0,
    volunteerMilestone: volunteerMilestone(u.volunteerCount || 0),
    volunteerNextMilestone: nextVolunteerMilestone(u.volunteerCount || 0),
    volunteerRoles: Array.isArray(u.volunteerRoles) ? u.volunteerRoles : [],
  };
}

const volunteerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200).optional(),
  contact: z.string().trim().min(1).max(200).optional(),
  message: z.string().trim().max(2000).optional().default(''),
  appInfo: z.string().trim().max(600).optional().default(''),
  turnstileToken: z.string().optional(),
}).refine((v) => !!(v.email || v.contact), { message: 'contact required' });

export function createPublicRoutes(deps = {}) {
  const router = express.Router();
  const env = deps.env || process.env;
  const rateStore = createRateLimitStore(env);
  const volunteerLimit = createSimpleRateLimit({
    windowMs: 15 * 60_000, max: 10, keyPrefix: '5kv-volunteer', store: rateStore,
    onLimited: () => logFiveKEvent('rate_limit.blocked', { code: 'RATE_LIMITED' }),
  });

  router.get('/health', (_req, res) => {
    const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    res.json({
      ok: true,
      service: '5k-verde',
      db: dbStates[getFiveKReadyState()] || 'unknown',
    });
  });

  router.get('/app-version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      minVersion: MIN_CLIENT_VERSION,
      recommendedVersion: RECOMMENDED_CLIENT_VERSION,
      androidDownloadUrl: 'https://github.com/atb1983/5k-vuelta/releases/latest',
    });
  });

  router.get('/config', (req, res) => {
    const isProd = String(env.NODE_ENV || '') === 'production';
    const configuredSiteKey = String(env.TURNSTILE_SITE_KEY || '').trim();
    const hasSecret = Boolean(String(env.TURNSTILE_SECRET_KEY || '').trim());
    // Local development with only the secret set gets the visible Cloudflare test widget;
    // server verification is skipped in that half-configured development mode.
    const devTestKey = '1x00000000000000000000AA';
    const requestHost = String(req.hostname || '').toLowerCase().replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
    const isLocalDev = !isProd && (requestHost === 'localhost' || requestHost === '127.0.0.1' || requestHost === '::1');
    // A production sitekey rejects localhost with Turnstile error 110200. Local dev
    // skips server verification, so use Cloudflare's test widget there instead.
    const turnstileSiteKey = isLocalDev && (configuredSiteKey || hasSecret)
      ? devTestKey
      : configuredSiteKey || (!isProd && hasSecret ? devTestKey : null);
    setPublicCache(res, 300, 3600);
    res.json({
      ok: true,
      config: {
        turnstileSiteKey,
        googleClientId: googleAuthClientId(env) || null,
        eventName: '5K La Vuelta Verde',
        webPushPublicKey: String(env.FB_WEB_PNS_PUBLIC || '').trim() || null,
        webPushSenderId: String(env.FB_SENDER_ID || '').trim() || null,
      },
    });
  });

  router.get('/summary', async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || '').trim().toLowerCase();
      const payload = await publicApiCache.wrap(`summary:${courseSlug}`, 30_000, async () => {
        const [latest, totalEvents, totalRunners, stats] = await Promise.all([
          eventsRepo.findLatestSummaryLean(courseSlug),
          eventsRepo.countEvents(courseSlug),
          usersRepo.countUsers(),
          eventsRepo.getSummaryStats(courseSlug),
        ]);
                  return { ok: true, latest: await eventDto(latest), totals: { totalEvents, totalRunners, totalFinishes: stats.totalFinishes, recordSeconds: stats.recordSeconds } };
      });
      setPublicCache(res, 60, 300);
      res.json(payload);
    } catch (err) {
      res.status(500).json({ ok: false, error: 'SUMMARY_FAILED' });
    }
  });

  router.get('/volunteer-roster', async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const payload = await publicApiCache.wrap(`roster:${courseSlug}`, 30_000, async () => {
        const today = new Date().toISOString().slice(0, 10);
        const entries = await volunteerRosterRepo.listFrom(courseSlug, today).catch(() => []);
        const dates = (await buildRosterDates(entries)).slice(0, 12);
        return { ok: true, courseSlug, today, dates };
      });
      setPublicCache(res, 60, 300);
      res.json(payload);
    } catch {
      res.status(500).json({ ok: false, error: 'ROSTER_FAILED' });
    }
  });

  router.get('/news', async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || '').trim().toLowerCase() || 'ciudad-real-playa-park';
      const payload = await publicApiCache.wrap(`news:${courseSlug}`, 20_000, async () => {
        const [posts, status] = await Promise.all([
          newsRepo.listPublished(30, courseSlug),
          newsRepo.getStatus(courseSlug),
        ]);
        return {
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
            publishedAt: p.publishedAt || p.createdAt || null,
          })),
        };
      });
      setPublicCache(res, 30, 300);
      res.json(payload);
    } catch {
      res.status(500).json({ ok: false, error: 'NEWS_FAILED' });
    }
  });

  router.get('/courses', (_req, res) => {
    const { defaultCourseSlug, courses } = listCourseConfigs();
    setPublicCache(res, 3600, 86400);
    res.json({
      ok: true,
      defaultCourseSlug,
      courses: courses.map((c) => ({
        id: c?.course?.slug || '',
        slug: c?.course?.slug || '',
        name: c?.course?.name || c?.course?.slug || '5K La Vuelta Verde',
        distanceKm: c?.course?.distanceKm || 5,
        locationName: c?.course?.name || '',
      })),
    });
  });

  router.get('/course', (_req, res) => {
    setPublicCache(res, 3600, 86400);
    res.json({ ok: true, course: loadCourseConfig() });
  });

  router.get('/course/:slug', async (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const cfg = loadCourseConfig(slug);
    if (cfg) {
      setPublicCache(res, 3600, 86400);
      return res.json({ ok: true, course: cfg });
    }
    // Simulated courses live in Mongo (admin-only data) and are flagged as simulated.
    const sim = await simulatedCoursesRepo.findBySlug(slug).catch(() => null);
    if (!sim) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
    setPublicCache(res, 60, 300);
    return res.json({
      ok: true,
      course: {
        simulated: true,
        course: { slug: sim.slug, name: sim.name, distanceKm: sim.distanceKm || 5 },
        safety: {},
        map: {},
        description: {},
        facilities: {},
        gettingThere: {},
        postRunCoffee: {},
        footer: { sponsors: [], social: {} },
      },
    });
  });

  router.get('/results', async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || '').trim().toLowerCase();
      const payload = await publicApiCache.wrap(`results:${courseSlug}`, 30_000, async () => {
        const events = await eventsRepo.listEventsLean(courseSlug);
        return { ok: true, results: await Promise.all(events.map(eventDto)) };
      });
      setPublicCache(res, 60, 600);
      res.json(payload);
    } catch {
      res.status(500).json({ ok: false, error: 'RESULTS_FAILED' });
    }
  });

  router.get('/results/latest', async (req, res) => {
    try {
      const courseSlug = String(req.query?.courseSlug || '').trim().toLowerCase();
      const payload = await publicApiCache.wrap(`result:latest:${courseSlug}`, 30_000, async () => {
        const ev = await eventWithDateStatus(await eventsRepo.findLatestLean(courseSlug));
        if (!ev) return null;
        return { ok: true, event: await eventDetailDto(ev) };
      });
      if (!payload) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      setPublicCache(res, 60, 600);
      res.json(payload);
    } catch {
      res.status(500).json({ ok: false, error: 'RESULT_FAILED' });
    }
  });

  router.get('/results/:date', async (req, res) => {
    try {
      const date = String(req.params.date || '');
      if (!isValidCalendarDate(date)) return res.status(400).json({ ok: false, error: 'INVALID_DATE' });
      const start = new Date(date + 'T00:00:00.000Z');
      const end = new Date(date + 'T23:59:59.999Z');
      const courseSlug = String(req.query?.courseSlug || '').trim().toLowerCase();
      const payload = await publicApiCache.wrap(`result:${date}:${courseSlug}`, 60_000, async () => {
        const ev = await eventWithDateStatus(await eventsRepo.findByDateRange(start, end, courseSlug));
        if (!ev) return null;
        return { ok: true, event: await eventDetailDto(ev) };
      });
      if (!payload) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      setPublicCache(res, 300, 86400);
      res.json(payload);
    } catch {
      res.status(500).json({ ok: false, error: 'RESULT_FAILED' });
    }
  });

  // Public status for a course and date, even when no event exists yet.
  router.get('/event-status', async (req, res) => {
    try {
      const date = String(req.query?.date || '');
      if (!isValidCalendarDate(date)) return res.status(400).json({ ok: false, error: 'INVALID_DATE' });
      const courseSlug = String(req.query?.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const payload = await publicApiCache.wrap(`event-status:${courseSlug}:${date}`, 15_000, async () => {
        const start = new Date(date + 'T00:00:00.000Z');
        const end = new Date(date + 'T23:59:59.999Z');
        const ev = await eventsRepo.findByDateRange(start, end, courseSlug);
        const record = await FiveKVerdeEventStatus.findOne({ courseSlug, eventDate: date }).lean().catch(() => null);
        const eventState = ev?.publicStatus && ev.publicStatus !== 'normal' ? ev.publicStatus : '';
        const state = eventState || record?.state || 'normal';
        const message = eventState ? (ev.publicStatusMessage || '') : (record?.state && record.state !== 'normal' ? (record.message || '') : '');
        const updatedAt = (!eventState && record?.updatedAt) ? new Date(record.updatedAt).toISOString() : null;
        return { ok: true, status: { courseSlug, date, state, message: state === 'normal' ? '' : message, updatedAt } };
      });
      setPublicCache(res, 30, 300);
      res.json(payload);
    } catch {
      res.status(500).json({ ok: false, error: 'STATUS_FAILED' });
    }
  });

  router.get('/events/:editionNumber', async (req, res) => {
    try {
      const editionNumber = Number(req.params.editionNumber);
      if (!Number.isInteger(editionNumber) || editionNumber < 1) return res.status(400).json({ ok: false, error: 'INVALID_EDITION' });
      const courseSlug = String(req.query?.courseSlug || '').trim().toLowerCase();
      const payload = await publicApiCache.wrap(`event:${editionNumber}:${courseSlug}`, 60_000, async () => {
        const ev = await eventWithDateStatus(await eventsRepo.findPublishedByEditionNumberLean(editionNumber, courseSlug));
        if (!ev) return null;
        return { ok: true, event: await eventDetailDto(ev) };
      });
      if (!payload) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      setPublicCache(res, 300, 86400);
      res.json(payload);
    } catch {
      res.status(500).json({ ok: false, error: 'RESULT_FAILED' });
    }
  });




  router.get('/parkrunner/:runnerId', async (req, res) => {
    try {
      const runnerId = String(req.params.runnerId || '').trim();
      const payload = await publicApiCache.wrap(`runner:${runnerId.toLowerCase()}`, 30_000, async () => {
        const user = await usersRepo.findByNormalizedRunnerId(runnerId.toLowerCase());
        if (!user) return null;
        const [events, volunteerEvents] = await Promise.all([
          eventsRepo.findByFinisherUser(user._id),
          eventsRepo.findByVolunteerRunnerId(user.runnerId),
        ]);
        const stats = buildRunnerStats({ user, events, volunteerEvents, courses: loadCourses() });
        return { ok: true, ...stats };
      });
      if (!payload) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      setPublicCache(res, 60, 300);
      res.json(payload);
    } catch {
      res.status(500).json({ ok: false, error: 'RUNNER_FAILED' });
    }
  });

  router.post('/volunteer', volunteerLimit, async (req, res) => {
    const parsed = volunteerSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const turnstile = await verifyTurnstileToken({ token: parsed.data.turnstileToken, remoteIp: req.ip, hostname: req.hostname, env });
    if (!turnstile.ok) return res.status(400).json({ ok: false, error: 'TURNSTILE_FAILED' });
    try {
      if (typeof deps.sendVolunteerEmail === 'function') {
        await deps.sendVolunteerEmail({
          name: parsed.data.name,
          email: parsed.data.email || parsed.data.contact || '',
          message: parsed.data.message || '',
          appInfo: parsed.data.appInfo || '',
        });
      }
      logFiveKEvent('volunteer.submitted', { submitted: true });
      return res.json({ ok: true });
    } catch {
      logFiveKEvent('volunteer.failed', { code: 'VOLUNTEER_FAILED' });
      return res.status(500).json({ ok: false, error: 'VOLUNTEER_FAILED' });
    }
  });

  return router;
}
