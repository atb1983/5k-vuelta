import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createFiveKVerdeApiRouter, createFiveKVerdePagesRouter } from './index.mjs';
import { connectFiveKDatabase, getFiveKDbName } from './db.mjs';
import { buildPasswordResetEmail, buildVolunteerEmail } from './services/email.service.mjs';
import { sendEmail } from './services/email-transport.mjs';
import { createStandaloneCsrf } from './middleware/csrf-origin.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load 5K-only env. Does not override existing process env values.
dotenv.config({ path: path.resolve(__dirname, '../.env'), override: false });

const app = express();
// Render sits in front of the app; trust one proxy hop so req.ip is the client.
app.set('trust proxy', 1);
const port = Number(process.env.PORT || 3010);
const mongoUri = process.env.FIVEK_VERDE_MONGO_URI || process.env.FIVEK_VERDE_MONGODB_URI || process.env.MONGO_URI || process.env.MONGO_URI_LOCAL || process.env.MONGODB_URI || '';
if (process.env.NODE_ENV === 'production') {
  const missing = [];
  if (!mongoUri) missing.push('FIVEK_VERDE_MONGO_URI or MONGO_URI');
  if (!String(process.env.APP_BASE_URL || '').trim()) missing.push('APP_BASE_URL');
  if (!String(process.env.FIVEK_VERDE_JWT_SECRET || '').trim()) missing.push('FIVEK_VERDE_JWT_SECRET');
  if (missing.length) throw new Error(`Missing required production env: ${missing.join(', ')}`);
}

app.use(express.json({ limit: '256kb' }));

// Standalone CSRF: signed token plus origin guard. No Trip Dialed route needed.
const csrf = createStandaloneCsrf(process.env);
app.get('/api/auth/csrf', csrf.issue);

app.use('/api', csrf.guard);

app.use('/api/5k-verde', createFiveKVerdeApiRouter({
  env: process.env,
  sendPasswordResetEmail: async ({ to, runnerId, token, req }) => {
    if (!to) return;
    const baseUrl = String(process.env.APP_BASE_URL || `${req?.protocol || 'http'}://${req?.get?.('host') || `localhost:${port}`}`).replace(/\/+$/, '');
    const resetUrl = `${baseUrl}/5k-verde/reset-password?token=${encodeURIComponent(token)}`;
    await sendEmail({ to, ...buildPasswordResetEmail({ runnerId, resetUrl }) }, process.env);
  },
  sendVolunteerEmail: async ({ name, email, message }) => {
    const admin = process.env.FIVEK_VERDE_VOLUNTEER_EMAIL || '';
    if (!admin) return;
    await sendEmail({ to: admin, ...buildVolunteerEmail({ name, email, message }) }, process.env);
  },
}));

// All 5K assets (including Leaflet) live in the 5K web folder.
app.use('/5k-verde', express.static(path.resolve(__dirname, '../web'), { index: false }));
app.use('/5k-verde', createFiveKVerdePagesRouter({}));

app.get('/', (_req, res) => res.redirect(302, '/5k-verde/'));
// Short link for the Android APK (encoded in the home page QR code).
const apkDownloadUrl = String(process.env.FIVEK_VERDE_APK_URL || 'https://github.com/atb1983/5k-vuelta/releases/latest').trim();
app.get('/app', (_req, res) => res.redirect(302, apkDownloadUrl));
app.get('/healthz', (_req, res) => res.status(200).json({ ok: true, app: '5k-la-vuelta-verde' }));

if (mongoUri) {
  await connectFiveKDatabase(mongoUri, process.env);
  console.log(`[5K] Mongo connected (database: ${getFiveKDbName(process.env)})`);
} else {
  console.warn('[5K] MONGO_URI missing; DB features unavailable');
}

app.listen(port, () => console.log(`[5K] standalone listening on http://localhost:${port}/5k-verde`));
