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
import { buildPasswordResetEmail, buildVolunteerEmail, buildVerificationEmail } from './services/email.service.mjs';
import { sendEmail } from './services/email-transport.mjs';
import { messageTemplatesRepo } from './repositories/message-templates.repo.mjs';
import { MESSAGE_TEMPLATE_DEFS_BY_KEY, renderEmailFromTemplate, isCommTemplateEnabled } from './services/message-templates.service.mjs';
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

function scheduleVolunteerReminders() {
  if (String(process.env.NODE_ENV || '') !== 'production') return;
  const sentKeys = new Set();
  const run = async () => {
    try {
      const def = MESSAGE_TEMPLATE_DEFS_BY_KEY.get('volunteer.reminder_2d_email');
      const override = def ? await messageTemplatesRepo.getByKey(def.key).catch(() => null) : null;
      if (!def || !isCommTemplateEnabled(def, override)) return;
      const target = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      const date = target.toISOString().slice(0, 10);
      const courseSlug = String(process.env.FIVEK_VERDE_DEFAULT_COURSE_SLUG || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
      const roster = await volunteerRosterRepo.listByDate(courseSlug, date).catch(() => []);
      if (!Array.isArray(roster) || roster.length === 0) return;
      const [yyyy, mm, dd] = date.split('-');
      const dateLabel = yyyy ? `${dd}/${mm}/${yyyy}` : date;
      const baseUrl = String(process.env.APP_BASE_URL || '').replace(/\/+$/, '');
      for (const v of roster) {
        const runnerId = String(v.runnerId || v.normalizedRunnerId || '').trim();
        const key = `${date}:${runnerId.toLowerCase()}`;
        if (!runnerId || sentKeys.has(key)) continue;
        const user = await usersRepo.findByNormalizedRunnerId(runnerId.toLowerCase(), { runnerId: 1, email: 1, firstName: 1, lastName: 1 }).catch(() => null);
        const to = String(user?.email || '').trim();
        if (!to) continue;
        const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || runnerId;
        const roles = Array.isArray(v.roles) ? v.roles.join(', ') : (String(v.role || 'Voluntario'));
        const msg = renderEmailFromTemplate(def, override, { displayName, dateLabel, locationName: 'Parque de la Vuelta Verde (Playa Park)', roles, contactEmail: process.env.FIVEK_VERDE_VOLUNTEER_EMAIL || '', infoUrl: `${baseUrl}/volunteer` });
        const result = await sendEmail({ to, ...msg }, process.env).catch(() => null);
        if (result?.sent !== false) sentKeys.add(key);
      }
    } catch (err) {
      console.error(`[5K] volunteer reminder failed: ${String(err?.message || err).slice(0, 200)}`);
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
