import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createFiveKVerdeApiRouter, createFiveKVerdePagesRouter } from './index.mjs';
import { clubsRepo } from './repositories/clubs.repo.mjs';
import { connectFiveKDatabase, getFiveKDbName } from './db.mjs';
import { auditRepo } from './repositories/audit.repo.mjs';
import { usersRepo } from './repositories/users.repo.mjs';
import { volunteerRosterRepo } from './repositories/volunteer-roster.repo.mjs';
import { attendanceRepo } from './repositories/attendance.repo.mjs';
import { pushTokensRepo } from './repositories/push-tokens.repo.mjs';
import { webPushSubsRepo } from './repositories/web-push-subs.repo.mjs';
import { sendPush, sendWebPush } from './services/push.service.mjs';
import { getFiveKDb } from './db.mjs';
import { buildPasswordResetEmail, buildVolunteerEmail, buildVerificationEmail } from './services/email.service.mjs';
import { sendEmail } from './services/email-transport.mjs';
import { messageTemplatesRepo } from './repositories/message-templates.repo.mjs';
import { MESSAGE_TEMPLATE_DEFS_BY_KEY, renderEmailFromTemplate, renderPushFromTemplate, isCommTemplateEnabled } from './services/message-templates.service.mjs';
import { createStandaloneCsrf } from './middleware/csrf-origin.mjs';
import { createCompression } from './middleware/compress.mjs';
import { createSecurityHeaders } from './middleware/security-headers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load 5K-only env. Does not override existing process env values.
dotenv.config({ path: path.resolve(__dirname, '../.env'), override: false });

const app = express();
// Render sits in front of the app; trust one proxy hop so req.ip is the client.
// If Cloudflare is added in front of Render, set FIVEK_VERDE_TRUST_PROXY_HOPS=2.
const trustProxyHops = Number.parseInt(process.env.FIVEK_VERDE_TRUST_PROXY_HOPS || '1', 10);
app.set('trust proxy', Number.isFinite(trustProxyHops) && trustProxyHops >= 1 ? trustProxyHops : 1);
app.disable('x-powered-by');

// Baseline security headers (CSP, HSTS, nosniff, etc.) for every response.
app.use(createSecurityHeaders(process.env));
const port = Number(process.env.PORT || 3010);
const mongoUri = process.env.FIVEK_VERDE_MONGO_URI || process.env.FIVEK_VERDE_MONGODB_URI || process.env.MONGO_URI || process.env.MONGO_URI_LOCAL || process.env.MONGODB_URI || '';
if (process.env.NODE_ENV === 'production') {
  const missing = [];
  if (!mongoUri) missing.push('FIVEK_VERDE_MONGO_URI or MONGO_URI');
  if (!String(process.env.APP_BASE_URL || '').trim()) missing.push('APP_BASE_URL');
  if (!String(process.env.FIVEK_VERDE_JWT_SECRET || '').trim()) missing.push('FIVEK_VERDE_JWT_SECRET');
  if (missing.length) throw new Error(`Missing required production env: ${missing.join(', ')}`);
}

app.use(createCompression());
const jsonParser = express.json({ limit: '256kb' });
// Database restore uploads a raw backup file (JSON or gzip), up to 25 MB.
app.use((req, res, next) => (req.path === '/api/5k-verde/admin/restore' ? next() : jsonParser(req, res, next)));

// Standalone CSRF: signed token plus origin guard. No Trip Dialed route needed.
const csrf = createStandaloneCsrf(process.env);
app.get('/api/auth/csrf', csrf.issue);

app.use('/api', csrf.guard);
app.post('/api/5k-verde/admin/restore', express.raw({ type: () => true, limit: '25mb' }), (_req, _res, next) => next());

app.use('/api/5k-verde', createFiveKVerdeApiRouter({
  env: process.env,
  sendPasswordResetEmail: async ({ to, runnerId, token, req }) => {
    if (!to) return;
    const baseUrl = String(process.env.APP_BASE_URL || `${req?.protocol || 'http'}://${req?.get?.('host') || `localhost:${port}`}`).replace(/\/+$/, '');
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
    const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('auth.reset_password');
    const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
    if (def && !isCommTemplateEnabled(def, override)) return;
    const msg = def ? renderEmailFromTemplate(def, override, { runnerId, resetUrl }) : buildPasswordResetEmail({ runnerId, resetUrl });
    await sendEmail({ to, ...msg }, process.env);
  },
  sendVerificationEmail: async ({ to, runnerId, verifyUrl }) => {
    if (!to) return;
    const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('auth.verify_email');
    const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
    if (def && !isCommTemplateEnabled(def, override)) return;
    const msg = def ? renderEmailFromTemplate(def, override, { runnerId, verifyUrl }) : buildVerificationEmail({ runnerId, verifyUrl });
    await sendEmail({ to, ...msg }, process.env);
  },
  sendVolunteerEmail: async ({ name, email, message, appInfo }) => {
    const admin = process.env.FIVEK_VERDE_VOLUNTEER_EMAIL || '';
    if (!admin) return;
    const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('admin.new_volunteer');
    const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
    if (def && !isCommTemplateEnabled(def, override)) return;
    const msg = def ? renderEmailFromTemplate(def, override, { name, email, message, appInfo }) : buildVolunteerEmail({ name, email, message, appInfo });
    await sendEmail({ to: admin, ...msg }, process.env);
  },
  sendWelcomeEmail: async ({ to, runnerId, displayName }) => {
    if (!to) return;
    const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('auth.welcome_email');
    const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
    if (!def || !isCommTemplateEnabled(def, override)) return;
    const baseUrl = String(process.env.APP_BASE_URL || '').replace(/\/+$/, '');
    const profileUrl = `${baseUrl}/parkrunner/${encodeURIComponent(runnerId)}/`;
    const msg = renderEmailFromTemplate(def, override, { runnerId, displayName: displayName || runnerId, profileUrl });
    await sendEmail({ to, ...msg }, process.env);
  },
  sendWelcomePush: async ({ runnerId, displayName }) => {
    const rid = String(runnerId || '').trim().toLowerCase();
    if (!rid) return;
    const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('auth.welcome_push');
    const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
    if (!def || !isCommTemplateEnabled(def, override)) return;
    const msg = renderPushFromTemplate(def, override, { runnerId: String(runnerId || '').trim(), displayName: displayName || runnerId });
    const [tokens, subs] = await Promise.all([
      pushTokensRepo.listByRunnerIds([rid]).catch(() => []),
      webPushSubsRepo.listByRunnerIds([rid]).catch(() => []),
    ]);
    const tokenList = (tokens || []).map((t) => t.token).filter(Boolean);
    const webSubs = (subs || []).filter((s) => s.endpoint && s.p256dh && s.auth);
    if (tokenList.length) await sendPush(tokenList, { title: msg.title, body: msg.body, data: { url: '/me/', type: 'welcome' } }, process.env).catch(() => null);
    if (webSubs.length) await sendWebPush(webSubs, { title: msg.title, body: msg.body, url: '/me/' }, process.env).catch(() => null);
  },
}));

// Unknown API paths return JSON instead of an HTML 404 page.
app.use('/api', (_req, res) => res.status(404).json({ ok: false, error: 'NOT_FOUND' }));

// All 5K assets (including Leaflet) live in the 5K web folder.
// Cache policy: sw.js, JS/CSS and HTML always revalidate so code updates load
// on the next refresh; images/fonts get a short HTTP cache.
// Legacy /5k-verde/... URLs redirect to the root app so old links still work.
app.get(/^\/5k-verde(\/.*)?$/, (req, res) => {
  const original = req.originalUrl || '/';
  const qIndex = original.indexOf('?');
  const pathPart = qIndex >= 0 ? original.slice(0, qIndex) : original;
  const query = qIndex >= 0 ? original.slice(qIndex) : '';
  let tail = pathPart.slice('/5k-verde'.length);
  if (!tail) tail = '/';
  return res.redirect(301, tail + query);
});

app.use('/', express.static(path.resolve(__dirname, '../web'), {
  index: false,
  dotfiles: 'ignore',
  setHeaders(res, filePath) {
    const base = path.basename(String(filePath || ''));
    if (base === 'sw.js' || /\.(?:css|js|mjs)$/i.test(base)) {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (/\.(?:png|jpe?g|webp|gif|svg|ico|woff2?)$/i.test(base)) {
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    } else {
      res.setHeader('Cache-Control', 'no-cache');
    }
  },
}));
app.use('/', createFiveKVerdePagesRouter({ clubsRepo }));

// Short link for the Android APK (encoded in the home page QR code).
const apkDownloadUrl = String(process.env.FIVEK_VERDE_APK_URL || 'https://github.com/atb1983/5k-vuelta/releases/latest').trim();
app.get('/app', (_req, res) => res.redirect(302, apkDownloadUrl));
app.get('/healthz', (_req, res) => res.status(200).json({ ok: true, app: '5k-la-vuelta-verde' }));

// Final error handler: JSON only, no stack traces or HTML error pages.
app.use((err, req, res, _next) => {
  if (res.headersSent) return;
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({ ok: false, error: 'INVALID_JSON' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ ok: false, error: 'PAYLOAD_TOO_LARGE' });
  }
  console.error(`[5K] unhandled error on ${req.method} ${req.path}: ${String(err?.message || err).slice(0, 200)}`);
  return res.status(500).json({ ok: false, error: 'INTERNAL_ERROR' });
});

async function wasCommSent(sends, key) {
  if (!sends) return false;
  const exists = await sends.findOne({ key }, { projection: { _id: 1 } }).catch(() => null);
  return !!exists;
}
async function markCommSent(sends, key, fields = {}) {
  if (!sends) return;
  await sends.updateOne({ key }, { $setOnInsert: { key, createdAt: new Date(), ...fields } }, { upsert: true }).catch(() => {});
}

function isQuietHoursNow(env = process.env) {
  const start = Number(env.FIVEK_QUIET_HOURS_START ?? 22); // 22:00
  const end = Number(env.FIVEK_QUIET_HOURS_END ?? 8);      // 08:00
  const tz = String(env.FIVEK_QUIET_HOURS_TZ || 'Europe/Madrid');
  let hour = new Date().getUTCHours();
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const h = parts.find((p) => p.type === 'hour')?.value;
    if (h != null) hour = Number(h);
  } catch { /* fallback UTC */ }
  if (!Number.isFinite(hour)) return false;
  if (start === end) return false;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}
async function sendPushToRunnerIdDirect(rid, msg, { url = '/', type = 'generic', category = '' } = {}) {
  const cat = String(category || '').trim();
  if (['results','reminders','volunteer','news'].includes(cat)) {
    const user = await usersRepo.findByNormalizedRunnerId(rid, { commPrefs: 1 }).catch(() => null);
    if (user && user?.commPrefs?.[cat] === false) return false;
  }
  const [tokens, subs] = await Promise.all([
    pushTokensRepo.listByRunnerIds([rid]).catch(() => []),
    webPushSubsRepo.listByRunnerIds([rid]).catch(() => []),
  ]);
  const tokenList = (tokens || []).map((t) => t.token).filter(Boolean);
  const webSubs = (subs || []).filter((s) => s.endpoint && s.p256dh && s.auth);
  let didSend = false;
  if (tokenList.length) { await sendPush(tokenList, { title: msg.title, body: msg.body, data: { url, type } }, process.env).catch(() => null); didSend = true; }
  if (webSubs.length) { await sendWebPush(webSubs, { title: msg.title, body: msg.body, url }, process.env).catch(() => null); didSend = true; }
  return didSend;
}

function scheduleVolunteerReminders() {
  if (String(process.env.NODE_ENV || '') !== 'production') return;
  const sentKeys = new Set();
  const run = async () => {
    try {
      const emailDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('volunteer.reminder_2d_email');
      const pushDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('volunteer.reminder_2d_push');
      const [emailOverride, pushOverride] = await Promise.all([
        emailDef ? messageTemplatesRepo.getByKey(emailDef.key).catch(() => null) : null,
        pushDef ? messageTemplatesRepo.getByKey(pushDef.key).catch(() => null) : null,
      ]);
      const emailEnabled = !!emailDef && isCommTemplateEnabled(emailDef, emailOverride);
      const pushEnabled = !!pushDef && isCommTemplateEnabled(pushDef, pushOverride);
      if (!emailEnabled && !pushEnabled) return;
      const target = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      const date = target.toISOString().slice(0, 10);
      const courseSlug = String(process.env.FIVEK_VERDE_DEFAULT_COURSE_SLUG || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const roster = await volunteerRosterRepo.listByDate(courseSlug, date).catch(() => []);
      if (!Array.isArray(roster) || roster.length === 0) return;
      const [yyyy, mm, dd] = date.split('-');
      const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : date;
      const baseUrl = String(process.env.APP_BASE_URL || '').replace(/\/+$/, '');
      const db = getFiveKDb();
      const sends = db ? db.collection('fivek_verde_comm_sends') : null;
      if (sends) await sends.createIndex({ key: 1 }, { unique: true }).catch(() => {});
      for (const v of roster) {
        const runnerId = String(v.runnerId || v.normalizedRunnerId || '').trim();
        const rid = runnerId.toLowerCase();
        const key = `volunteer.reminder_2d:${date}:${rid}`;
        if (!runnerId || sentKeys.has(key)) continue;
        if (sends) {
          const exists = await wasCommSent(sends, key);
          if (exists) { sentKeys.add(key); continue; }
        }
        const user = await usersRepo.findByNormalizedRunnerId(rid, { runnerId: 1, email: 1, firstName: 1, lastName: 1 }).catch(() => null);
        const to = String(user?.email || '').trim();
        const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || runnerId;
        const roles = Array.isArray(v.roles) ? v.roles.join(', ') : (String(v.role || 'Voluntario'));
        let didSend = false;
        if (emailEnabled && to) {
          const msg = renderEmailFromTemplate(emailDef, emailOverride, { displayName, dateLabel, locationName: 'Parque de la Vuelta Verde (Playa Park)', roles, contactEmail: process.env.FIVEK_VERDE_VOLUNTEER_EMAIL || '', infoUrl: `${baseUrl}/volunteer` });
          const result = await sendEmail({ to, ...msg }, process.env).catch(() => null);
          if (result?.sent !== false) didSend = true;
        }
        if (pushEnabled) {
          try {
            const pmsg = renderPushFromTemplate(pushDef, pushOverride, { dateLabel, locationName: 'Parque de la Vuelta Verde (Playa Park)', roles });
            const sent = await sendPushToRunnerIdDirect(rid, pmsg, { url: '/volunteer', type: 'volunteer_reminder', category: pushDef.category || 'volunteer' });
            if (sent) didSend = true;
          } catch { /* ignore push errors */ }
        }
        if (didSend) {
          sentKeys.add(key);
          await markCommSent(sends, key, { type: 'volunteer.reminder_2d', date, runnerId: rid });
        }
      }
    } catch (err) {
      console.error(`[5K] volunteer reminder failed: ${String(err?.message || err).slice(0, 200)}`);
    }
  };
  void run();
  const timer = setInterval(run, 24 * 60 * 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
}

function scheduleQueuedComms() {
  if (String(process.env.NODE_ENV || '') !== 'production') return;
  const run = async () => {
    try {
      const db = getFiveKDb();
      if (!db) return;
      const col = db.collection('fivek_verde_scheduled_comms');
      const now = new Date();
      const due = await col.find({ status: 'pending', scheduledAt: { $lte: now } }).sort({ scheduledAt: 1 }).limit(10).toArray().catch(() => []);
      for (const item of due) {
        const claimed = await col.findOneAndUpdate({ _id: item._id, status: 'pending' }, { $set: { status: 'sending', startedAt: new Date() } }, { returnDocument: 'after' }).catch(() => null);
        const doc = claimed?.value || claimed;
        if (!doc || doc.status !== 'sending') continue;
        try {
          if (doc.kind === 'push' || doc.kind === 'email') {
            const p = doc.payload || {};
            const audience = String(p.audience || 'all');
            let ids = [];
            if (audience === 'user') {
              const raw = String(p.user || '').trim().toLowerCase().replace(/^@+/, '');
              const user = raw ? (raw.includes('@') ? await usersRepo.findByEmail(raw) : await usersRepo.findByNormalizedRunnerId(raw)) : null;
              ids = user?.normalizedRunnerId ? [String(user.normalizedRunnerId).toLowerCase()] : [];
            } else if (audience === 'volunteers') {
              const rows = await usersRepo.listVolunteerRunnerIds().catch(() => []);
              ids = (rows || []).map((r) => String(r.normalizedRunnerId || '').toLowerCase()).filter(Boolean);
            } else if (audience === 'date') {
              const courseSlug = String(p.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
              const date = String(p.date || '').slice(0,10);
              const [intents, roster] = await Promise.all([
                attendanceRepo.listByDate(courseSlug, date).catch(() => []),
                volunteerRosterRepo.listByDate(courseSlug, date).catch(() => []),
              ]);
              ids = [...new Set([...(intents||[]), ...(roster||[])].map((r) => String(r.normalizedRunnerId || r.runnerId || '').toLowerCase()).filter(Boolean))];
            }
            const url = String(p.url || '/').trim() || '/';
            let sentCount = 0;
            if (doc.kind === 'push') {
              const msg = { title: String(p.title || ''), body: String(p.body || '') };
              if (audience === 'all') {
                const [tokens, subs] = await Promise.all([pushTokensRepo.listAll().catch(() => []), webPushSubsRepo.listAll().catch(() => [])]);
                const tokenList = (tokens || []).map((t) => t.token).filter(Boolean);
                const webSubs = (subs || []).filter((s) => s.endpoint && s.p256dh && s.auth);
                if (tokenList.length) { await sendPush(tokenList, { title: msg.title, body: msg.body, data: { url, type: 'admin_scheduled' } }, process.env).catch(() => null); sentCount += tokenList.length; }
                if (webSubs.length) { await sendWebPush(webSubs, { title: msg.title, body: msg.body, url }, process.env).catch(() => null); sentCount += webSubs.length; }
              } else {
                for (const rid of ids) { const sent = await sendPushToRunnerIdDirect(rid, msg, { url, type: 'admin_scheduled' }).catch(() => false); if (sent) sentCount++; }
              }
            } else {
              const subject = String(p.subject || 'Aviso 5K La Vuelta Verde').slice(0, 200);
              const body = String(p.body || '').trim();
              const baseUrl = String(process.env.APP_BASE_URL || '').replace(/\/+$/, '');
              const link = url.startsWith('http') ? url : (baseUrl ? `${baseUrl}${url.startsWith('/') ? url : `/${url}`}` : url);
              const recipients = audience === 'all'
                ? await usersRepo.listAllWithEmail().catch(() => [])
                : await usersRepo.findByNormalizedRunnerIds(ids, { email: 1, firstName: 1, lastName: 1, runnerId: 1 }).catch(() => []);
              const seen = new Set();
              for (const u of (recipients || [])) {
                const to = String(u?.email || '').trim().toLowerCase();
                if (!to || seen.has(to)) continue;
                seen.add(to);
                const name = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || String(u.runnerId || '');
                const r = await sendEmail({ to, subject, text: `${name ? `Hola ${name},\n\n` : ''}${body}\n\n${link ? `Enlace: ${link}\n\n` : ''}5K La Vuelta Verde`, html: `<p>${name ? `Hola ${name},` : 'Hola,'}</p><p>${String(body).replace(/\n/g,'<br>')}</p>${link ? `<p><a href="${link}">Abrir enlace</a></p>` : ''}<p>5K La Vuelta Verde</p>` }, process.env).catch(() => null);
                if (r?.sent !== false) sentCount++;
              }
            }
            await col.updateOne({ _id: item._id }, { $set: { status: 'sent', sentAt: new Date(), result: { sentCount } } }).catch(() => {});
          } else {
            await col.updateOne({ _id: item._id }, { $set: { status: 'skipped', error: 'UNSUPPORTED_KIND' } }).catch(() => {});
          }
        } catch (err) {
          await col.updateOne({ _id: item._id }, { $set: { status: 'failed', error: String(err?.message || err).slice(0, 200) } }).catch(() => {});
        }
      }
    } catch (err) {
      console.error(`[5K] scheduled comms failed: ${String(err?.message || err).slice(0, 200)}`);
    }
  };
  void run();
  const timer = setInterval(run, 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
}

function scheduleParticipantReminders() {
  if (String(process.env.NODE_ENV || '') !== 'production') return;
  const run = async () => {
    try {
      const db = getFiveKDb();
      const sends = db ? db.collection('fivek_verde_comm_sends') : null;
      if (sends) await sends.createIndex({ key: 1 }, { unique: true }).catch(() => {});

      // 1 day before: remind signed-up participants.
      const p1Def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('event.participant_reminder_1d_push');
      const p1Override = p1Def ? await messageTemplatesRepo.getByKey(p1Def.key).catch(() => null) : null;
      if (p1Def && isCommTemplateEnabled(p1Def, p1Override)) {
        const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const [yyyy, mm, dd] = tomorrow.split('-');
        const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : tomorrow;
        const courseSlug = String(process.env.FIVEK_VERDE_DEFAULT_COURSE_SLUG || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
        const rows = await attendanceRepo.listByDate(courseSlug, tomorrow).catch(() => []);
        let sentCount1d = 0;
        for (const row of (rows || [])) {
          if (sentCount1d >= 300) break;
          const rid = String(row?.normalizedRunnerId || row?.runnerId || '').trim().toLowerCase();
          if (!rid) continue;
          const key = `participant.reminder_1d:${tomorrow}:${rid}`;
          if (await wasCommSent(sends, key)) continue;
          const msg = renderPushFromTemplate(p1Def, p1Override, { dateLabel, locationName: 'Parque de la Vuelta Verde (Playa Park)' });
          const sent = await sendPushToRunnerIdDirect(rid, msg, { url: '/', type: 'participant_reminder_1d', category: p1Def.category || 'reminders' }).catch(() => false);
          if (sent) { await markCommSent(sends, key, { type: 'participant.reminder_1d', date: tomorrow, runnerId: rid }); sentCount1d++; }
        }
      }

      // 21 days inactive: users who participated before but not in last 21 days.
      const p21Def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('event.participant_reminder_21d_push');
      const p21Override = p21Def ? await messageTemplatesRepo.getByKey(p21Def.key).catch(() => null) : null;
      if (p21Def && isCommTemplateEnabled(p21Def, p21Override) && db) {
        const today = new Date().toISOString().slice(0, 10);
        const cutoff = new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const month = today.slice(0, 7);
        const attendance = db.collection('fivek_verde_attendance');
        const agg = await attendance.aggregate([
          { $group: { _id: '$normalizedRunnerId', lastDate: { $max: '$date' } } },
          { $match: { _id: { $nin: [null, ''] }, lastDate: { $lte: cutoff } } },
          { $limit: 500 },
        ]).toArray().catch(() => []);
        let sentCount21d = 0;
        for (const row of agg) {
          if (sentCount21d >= 200) break;
          if (isQuietHoursNow()) break;
          const rid = String(row?._id || '').trim().toLowerCase();
          const lastDate = String(row?.lastDate || '').trim();
          if (!rid || !lastDate) continue;
          const key = `participant.reminder_21d:${month}:${rid}`;
          if (await wasCommSent(sends, key)) continue;
          const user = await usersRepo.findByNormalizedRunnerId(rid, { runnerId: 1, firstName: 1, lastName: 1 }).catch(() => null);
          const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || String(user?.runnerId || rid);
          const msg = renderPushFromTemplate(p21Def, p21Override, { displayName, days: '21' });
          const sent = await sendPushToRunnerIdDirect(rid, msg, { url: '/', type: 'participant_reminder_21d', category: p21Def.category || 'reminders' }).catch(() => false);
          if (sent) { await markCommSent(sends, key, { type: 'participant.reminder_21d', month, runnerId: rid, lastDate }); sentCount21d++; }
        }
      }

      // Email verification reminder (24h after registration, not verified): generate fresh token.
      const vDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('auth.verify_reminder_email');
      const vOverride = vDef ? await messageTemplatesRepo.getByKey(vDef.key).catch(() => null) : null;
      if (vDef && isCommTemplateEnabled(vDef, vOverride) && db) {
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const usersCol = db.collection('fivek_verde_users');
        const pending = await usersCol.find({
          emailVerified: { $ne: true },
          email: { $exists: true, $nin: [null, ''] },
          createdAt: { $lte: cutoff },
        }, { projection: { runnerId: 1, email: 1, createdAt: 1 } }).limit(200).toArray().catch(() => []);
        const baseUrl = String(process.env.APP_BASE_URL || '').replace(/\/+$/, '');
        for (const u of pending) {
          const rid = String(u?.runnerId || '').trim().toLowerCase();
          const to = String(u?.email || '').trim();
          if (!rid || !to) continue;
          const key = `auth.verify_reminder:${rid}`;
          if (await wasCommSent(sends, key)) continue;
          const verificationToken = crypto.randomBytes(32).toString('hex');
          const tokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
          await usersCol.updateOne({ _id: u._id }, { $set: { emailVerificationTokenHash: tokenHash } }).catch(() => null);
          const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(verificationToken)}`;
          const msg = renderEmailFromTemplate(vDef, vOverride, { runnerId: String(u?.runnerId || rid), verifyUrl });
          const result = await sendEmail({ to, ...msg }, process.env).catch(() => null);
          if (result?.sent !== false) await markCommSent(sends, key, { type: 'auth.verify_reminder', runnerId: rid });
        }
      }

      // Missing volunteers tomorrow: remind admins.
      const mvDef = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('volunteer.missing_tomorrow_push');
      const mvOverride = mvDef ? await messageTemplatesRepo.getByKey(mvDef.key).catch(() => null) : null;
      if (mvDef && isCommTemplateEnabled(mvDef, mvOverride)) {
        const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const [yyyy, mm, dd] = tomorrow.split('-');
        const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : tomorrow;
        const courseSlug = String(process.env.FIVEK_VERDE_DEFAULT_COURSE_SLUG || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
        const key = `volunteer.missing_tomorrow:${tomorrow}:${courseSlug}`;
        if (!(await wasCommSent(sends, key))) {
          let shouldWarn = false;
          if (db) {
            const ev = await db.collection('fivek_verde_events').findOne({ courseSlug, date: tomorrow, status: { $ne: 'cancelled' } }, { projection: { _id: 1 } }).catch(() => null);
            const roster = await volunteerRosterRepo.listByDate(courseSlug, tomorrow).catch(() => []);
            const assignedCount = Array.isArray(roster) ? roster.length : 0;
            const neededCount = 3;
            // warn if event exists and roster is low, or if roster is low but there are signups (likely event happening)
            const attendance = await attendanceRepo.listByDate(courseSlug, tomorrow).catch(() => []);
            const hasAttendance = Array.isArray(attendance) && attendance.length > 0;
            if ((ev || hasAttendance) && assignedCount < neededCount) {
              shouldWarn = true;
              const admins = await usersRepo.listApprovers().catch(() => []);
              const adminIds = [...new Set((admins || []).map((u) => String(u.normalizedRunnerId || u.runnerId || '').trim().toLowerCase()).filter(Boolean))];
              if (adminIds.length) {
                const msg = renderPushFromTemplate(mvDef, mvOverride, { dateLabel, assignedCount: String(assignedCount), neededCount: String(neededCount) });
                let any = false;
                for (const rid of adminIds) {
                  const sent = await sendPushToRunnerIdDirect(rid, msg, { url: '/admin', type: 'volunteer_missing_tomorrow', category: mvDef.category || 'volunteer' }).catch(() => false);
                  if (sent) any = true;
                }
                if (any || adminIds.length) await markCommSent(sends, key, { type: 'volunteer.missing_tomorrow', date: tomorrow, courseSlug, assignedCount, neededCount });
              } else {
                await markCommSent(sends, key, { type: 'volunteer.missing_tomorrow', date: tomorrow, courseSlug, assignedCount, neededCount, note: 'no_admins' });
              }
            } else if (!ev && !hasAttendance) {
              // No event signal; don't spam.
            } else {
              // Enough volunteers; mark as checked so we don't recheck repeatedly.
              await markCommSent(sends, key, { type: 'volunteer.missing_tomorrow', date: tomorrow, courseSlug, assignedCount, neededCount, note: 'enough' });
            }
          }
          void shouldWarn;
        }
      }
    } catch (err) {
      console.error(`[5K] participant/verify reminder failed: ${String(err?.message || err).slice(0, 200)}`);
    }
  };
  void run();
  const timer = setInterval(run, 24 * 60 * 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
}

// Automatic audit-log retention in production (FIVEK_VERDE_AUDIT_RETENTION_DAYS).
// Runs once at startup and every 24h. Set FIVEK_VERDE_AUDIT_PRUNE_AUTO=false to
// disable; set FIVEK_VERDE_AUDIT_RETENTION_DAYS=0 to keep audit logs forever.
function scheduleAuditPrune() {
  if (String(process.env.NODE_ENV || '') !== 'production') return;
  if (String(process.env.FIVEK_VERDE_AUDIT_PRUNE_AUTO || '').toLowerCase() === 'false') return;
  const days = Number.parseInt(process.env.FIVEK_VERDE_AUDIT_RETENTION_DAYS ?? '180', 10);
  if (!Number.isFinite(days) || days <= 0) return;
  const run = async () => {
    try {
      const result = await auditRepo.pruneOlderThan(days);
      if (result?.deletedCount) console.log(`[5K] audit prune: removed ${result.deletedCount} entries older than ${days} days`);
    } catch (err) {
      console.error(`[5K] audit prune failed: ${String(err?.message || err).slice(0, 200)}`);
    }
  };
  void run();
  const timer = setInterval(run, 24 * 60 * 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
}

// Start listening first so static pages and /healthz stay available even when
// Mongo is slow or down. DB connection retries in the background.
async function connectMongoWithRetry() {
  let delayMs = 5000;
  for (;;) {
    try {
      await connectFiveKDatabase(mongoUri, process.env);
      console.log(`[5K] Mongo connected (database: ${getFiveKDbName(process.env)})`);
      scheduleAuditPrune();
      scheduleVolunteerReminders();
      scheduleParticipantReminders();
      scheduleQueuedComms();
      return;
    } catch (err) {
      let message = String(err?.message || err || 'unknown error');
      if (/alert number 80|ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR/i.test(message)) {
        message += ' (hint: check the MongoDB Atlas Network Access IP allowlist)'; 
      }
      console.error(`[5K] Mongo connection failed: ${message}. Retrying in ${Math.round(delayMs / 1000)}s`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      delayMs = Math.min(delayMs * 2, 60_000);
    }
  }
}

if (mongoUri) {
  void connectMongoWithRetry();
} else {
  console.warn('[5K] MONGO_URI missing; DB features unavailable');
}

app.listen(port, () => console.log(`[5K] standalone listening on http://localhost:${port}/`));
