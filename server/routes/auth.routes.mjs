import express from 'express';
import bcrypt from 'bcrypt';
import { registerSchema, loginSchema, runnerIdSchema } from '../schemas/auth.schemas.mjs';
import { createSimpleRateLimit } from '../middleware/rate-limit.mjs';
import { createRateLimitStore } from '../middleware/rate-limit-store.mjs';
import { verifyTurnstileToken } from '../services/turnstile.service.mjs';
import { buildGoogleWalletSaveUrl, walletAvailability, walletBaseUrl, createApplePass } from '../services/wallet.service.mjs';
import { profileUpdateSchema, passwordChangeSchema, forgotPasswordSchema, resetPasswordSchema } from '../schemas/profile.schemas.mjs';
import {
  signUserToken,
  verifyUserToken,
  isTokenValidForUser,
  cookieOptions,
  publicUser,
  registerUser,
  verifyEmailToken,
  authenticateUser,
  authenticateGoogleUser,
  getUserByRunnerId,
  createPasswordResetToken,
  resetPasswordWithToken,
} from '../services/auth.service.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';
import { pushTokensRepo } from '../repositories/push-tokens.repo.mjs';
import { webPushSubsRepo } from '../repositories/web-push-subs.repo.mjs';
import { eventsRepo } from '../repositories/events.repo.mjs';
import { buildRunnerStats } from '../services/runner-stats.service.mjs';
import { loadCourses } from '../services/courses.service.mjs';
import { logFiveKEvent } from '../services/log.service.mjs';
import { verifyGoogleIdToken, googleAuthClientId } from '../services/google-auth.service.mjs';

const COOKIE = '5kverde_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

function getCookie(req, name) {
  const header = String(req.headers?.cookie || '');
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function createRequireUser(env) {
  return async function requireUser(req, res, next) {
    const token = getCookie(req, COOKIE);
    const payload = verifyUserToken(token, env);
    if (!payload?.sub) return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
    try {
      const user = await usersRepo.findAuthState(String(payload.sub).toLowerCase());
      if (!user || !isTokenValidForUser(payload, user)) {
        return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
      }
    } catch {
      return res.status(500).json({ ok: false, error: 'AUTH_CHECK_FAILED' });
    }
    req.fivekUser = payload;
    return next();
  };
}

function sessionPayload(user, env) {
  return signUserToken({
    sub: user.normalizedRunnerId,
    runnerId: user.runnerId,
    sv: Number(user.sessionVersion || 0),
    exp: Date.now() + SESSION_TTL_MS,
  }, env);
}

export function createAuthRoutes(deps = {}) {
  const router = express.Router();
  // Account and session responses must never be cached by browsers or proxies.
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const env = deps.env || process.env;
  const requireUser = createRequireUser(env);
  const rateStore = createRateLimitStore(env);
  const onRateLimited = () => logFiveKEvent('rate_limit.blocked', { code: 'RATE_LIMITED' });
  const authLimit = createSimpleRateLimit({ windowMs: 60_000, max: 20, keyPrefix: '5kv-auth', store: rateStore, onLimited: onRateLimited });
  // Per-account brute-force guard for password login.
  // Uses the shared rate-limit store when configured (Mongo), otherwise in-memory.
  const accountAttempts = new Map();
  const ACCOUNT_WINDOW_MS = 15 * 60_000;
  const ACCOUNT_MAX = 10;
  function accountKey(ns, identifier) { return `${ns}:${String(identifier || '').trim().toLowerCase()}`; }
  async function accountBlocked(ns, identifier) {
    const key = accountKey(ns, identifier);
    if (!rateStore) {
      const entry = accountAttempts.get(key);
      if (!entry) return false;
      if (Date.now() - entry.firstAt > ACCOUNT_WINDOW_MS) { accountAttempts.delete(key); return false; }
      return entry.count >= ACCOUNT_MAX;
    }
    try {
      const doc = await rateStore.get(key);
      if (!doc) return false;
      if (Date.now() > doc.resetAt) { await rateStore.delete(key); return false; }
      return doc.count >= ACCOUNT_MAX;
    } catch {
      return false;
    }
  }
  async function recordAccountFailure(ns, identifier) {
    const key = accountKey(ns, identifier);
    if (!rateStore) {
      const now = Date.now();
      const entry = accountAttempts.get(key);
      if (!entry || now - entry.firstAt > ACCOUNT_WINDOW_MS) accountAttempts.set(key, { count: 1, firstAt: now });
      else entry.count += 1;
      return;
    }
    try { await rateStore.increment(key, { windowMs: ACCOUNT_WINDOW_MS }); } catch { /* ignore */ }
  }
  async function clearAccountFailures(ns, identifier) {
    const key = accountKey(ns, identifier);
    if (!rateStore) { accountAttempts.delete(key); return; }
    try { await rateStore.delete(key); } catch { /* ignore */ }
  }
  const forgotLimit = createSimpleRateLimit({ windowMs: 15 * 60_000, max: 10, keyPrefix: '5kv-forgot', store: rateStore, onLimited: onRateLimited });
  const walletLimit = createSimpleRateLimit({ windowMs: 60_000, max: 60, keyPrefix: '5kv-wallet', store: rateStore, onLimited: onRateLimited });

  router.get('/auth/check-id/:runnerId', authLimit, async (req, res) => {
    const parsed = runnerIdSchema.safeParse(req.params.runnerId);
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_RUNNER_ID' });
    const normalized = parsed.data.toLowerCase();
    const exists = await usersRepo.findByNormalizedRunnerId(normalized);
    if (!exists) return res.json({ ok: true, available: true, suggestions: [] });
    const base = parsed.data;
    const suggestions = [`${base}5k`, `${base}_verde`, `${base}26`].slice(0, 3);
    return res.json({ ok: true, available: false, suggestions });
  });

  router.post('/auth/register', authLimit, async (req, res) => {
    const parsed = registerSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const turnstile = await verifyTurnstileToken({ token: req.body?.turnstileToken, remoteIp: req.ip, hostname: req.hostname, env });
    if (!turnstile.ok) return res.status(400).json({ ok: false, error: 'TURNSTILE_FAILED' });
    try {
      const user = await registerUser(parsed.data);
      const verificationToken = user?.verificationToken;
      if (verificationToken && user?.email && typeof deps.sendVerificationEmail === 'function') {
        const baseUrl = String(env.APP_BASE_URL || '').replace(/\/+$/, '');
        const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(verificationToken)}`;
        await deps.sendVerificationEmail({ to: user.email, runnerId: user.runnerId, verifyUrl });
      }
      if (user?.email && typeof deps.sendWelcomeEmail === 'function') {
        void deps.sendWelcomeEmail({ to: user.email, runnerId: user.runnerId, displayName: user.displayName || user.runnerId }).catch(() => {});
      }
      if (user?.runnerId && typeof deps.sendWelcomePush === 'function') {
        void deps.sendWelcomePush({ runnerId: user.runnerId, displayName: user.displayName || user.runnerId }).catch(() => {});
      }
      res.cookie(COOKIE, sessionPayload(user, env), cookieOptions(env));
      return res.status(201).json({ ok: true, user: publicUser(user) });
    } catch (err) {
      if (err?.code === 'EMAIL_TAKEN') return res.status(409).json({ ok: false, error: 'EMAIL_TAKEN' });
      if (String(err?.message) === 'JWT_SECRET_MISSING') {
        logFiveKEvent('auth.register_failed', { code: 'AUTH_CONFIG_ERROR' });
        return res.status(500).json({ ok: false, error: 'AUTH_CONFIG_ERROR' });
      }
      logFiveKEvent('auth.register_failed', { code: 'REGISTER_FAILED' });
      return res.status(500).json({ ok: false, error: 'REGISTER_FAILED' });
    }
  });

  router.get('/auth/verify-email', authLimit, async (req, res) => {
    const token = String(req.query?.token || '').trim();
    if (!token) return res.status(400).json({ ok: false, error: 'TOKEN_REQUIRED' });
    try {
      const user = await verifyEmailToken(token);
      if (!user) return res.status(400).json({ ok: false, error: 'INVALID_OR_EXPIRED_TOKEN' });
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'VERIFY_FAILED' });
    }
  });

  router.post('/auth/login', authLimit, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const identifier = parsed.data?.runnerId || parsed.data?.email || '';
    if (await accountBlocked('login', identifier)) return res.status(429).json({ ok: false, error: 'RATE_LIMITED' });
    try {
      const user = await authenticateUser(parsed.data);
      if (!user) {
        await recordAccountFailure('login', identifier);
        logFiveKEvent('auth.login_rejected', { code: 'INVALID_CREDENTIALS' });
        return res.status(401).json({ ok: false, error: 'INVALID_CREDENTIALS' });
      }
      await clearAccountFailures('login', identifier);
      res.cookie(COOKIE, sessionPayload(user, env), cookieOptions(env));
      return res.json({ ok: true, user: publicUser(user) });
    } catch (err) {
      const code = String(err?.message || '');
      if (code === 'JWT_SECRET_MISSING') {
        logFiveKEvent('auth.login_failed', { code: 'AUTH_CONFIG_ERROR' });
        return res.status(500).json({ ok: false, error: 'AUTH_CONFIG_ERROR' });
      }
      if (code === 'EMAIL_NOT_VERIFIED') {
        logFiveKEvent('auth.login_rejected', { code: 'EMAIL_NOT_VERIFIED' });
        return res.status(403).json({ ok: false, error: 'EMAIL_NOT_VERIFIED' });
      }
      logFiveKEvent('auth.login_failed', { code: 'LOGIN_FAILED' });
      return res.status(500).json({ ok: false, error: 'LOGIN_FAILED' });
    }
  });

  // Sign in or sign up with a Google ID token from Google Identity Services.
  router.post('/auth/google', authLimit, async (req, res) => {
    const clientId = googleAuthClientId(env);
    if (!clientId) return res.status(503).json({ ok: false, error: 'GOOGLE_AUTH_NOT_CONFIGURED' });
    const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
    if (!credential) return res.status(400).json({ ok: false, error: 'GOOGLE_TOKEN_REQUIRED' });
    let identity;
    try {
      identity = await verifyGoogleIdToken(credential, { clientId });
    } catch (err) {
      const code = String(err?.code || err?.message || '');
      if (code === 'GOOGLE_TOKEN_INVALID') {
        logFiveKEvent('auth.google_rejected', { code: 'GOOGLE_TOKEN_INVALID' });
        return res.status(401).json({ ok: false, error: 'GOOGLE_TOKEN_INVALID' });
      }
      logFiveKEvent('auth.google_failed', { code: 'GOOGLE_AUTH_FAILED' });
      return res.status(500).json({ ok: false, error: 'GOOGLE_AUTH_FAILED' });
    }
    try {
      if (await accountBlocked('google', identity.email)) return res.status(429).json({ ok: false, error: 'RATE_LIMITED' });
      const { user, created } = await authenticateGoogleUser(identity);
      res.cookie(COOKIE, sessionPayload(user, env), cookieOptions(env));
      logFiveKEvent('auth.google_login', { code: created ? 'GOOGLE_SIGNUP' : 'GOOGLE_LOGIN' });
      return res.status(created ? 201 : 200).json({ ok: true, created, user: publicUser(user) });
    } catch (err) {
      const code = String(err?.message || '');
      if (code === 'JWT_SECRET_MISSING') {
        logFiveKEvent('auth.google_failed', { code: 'AUTH_CONFIG_ERROR' });
        return res.status(500).json({ ok: false, error: 'AUTH_CONFIG_ERROR' });
      }
      if (code === 'GOOGLE_ACCOUNT_MISMATCH') {
        await recordAccountFailure('google', identity?.email);
        logFiveKEvent('auth.google_rejected', { code: 'GOOGLE_ACCOUNT_MISMATCH' });
        return res.status(409).json({ ok: false, error: 'GOOGLE_ACCOUNT_MISMATCH' });
      }
      logFiveKEvent('auth.google_failed', { code: 'GOOGLE_AUTH_FAILED' });
      return res.status(500).json({ ok: false, error: 'GOOGLE_AUTH_FAILED' });
    }
  });

  router.post('/auth/logout', (_req, res) => {
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  router.post('/auth/forgot-password', forgotLimit, async (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body || {});
    // Generic response to avoid account enumeration.
    if (!parsed.success) return res.status(200).json({ ok: true });
    const resetIdentifier = parsed.data?.email || parsed.data?.identifier || parsed.data?.runnerId || '';
    if (await accountBlocked('reset', resetIdentifier)) return res.status(200).json({ ok: true });
    const turnstile = await verifyTurnstileToken({ token: req.body?.turnstileToken, remoteIp: req.ip, hostname: req.hostname, env });
    if (!turnstile.ok) return res.status(200).json({ ok: true });
    try {
      await recordAccountFailure('reset', resetIdentifier);
      const result = await createPasswordResetToken(parsed.data);
      if (result?.token && result?.user?.email && typeof deps.sendPasswordResetEmail === 'function') {
        await deps.sendPasswordResetEmail({
          to: result.user.email,
          runnerId: result.user.runnerId,
          token: result.token,
          req,
        });
      }
    } catch {
      // swallow - generic response; log only a safe code
      logFiveKEvent('auth.reset_email_failed', { code: 'SEND_FAILED' });
    }
    return res.status(200).json({ ok: true });
  });

  router.post('/auth/reset-password', forgotLimit, async (req, res) => {
    const parsed = resetPasswordSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const user = await resetPasswordWithToken(parsed.data);
      if (!user) {
        logFiveKEvent('auth.reset_rejected', { code: 'INVALID_OR_EXPIRED_TOKEN' });
        return res.status(400).json({ ok: false, error: 'INVALID_OR_EXPIRED_TOKEN' });
      }
      return res.json({ ok: true });
    } catch {
      logFiveKEvent('auth.reset_failed', { code: 'RESET_FAILED' });
      return res.status(500).json({ ok: false, error: 'RESET_FAILED' });
    }
  });

  router.get('/me', requireUser, async (req, res) => {
    const user = await getUserByRunnerId(req.fivekUser.sub);
    if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
    res.json({ ok: true, user: publicUser(user) });
  });

  router.get('/me/stats', requireUser, async (req, res) => {
    try {
      const user = await getUserByRunnerId(req.fivekUser.sub);
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const [events, volunteerEvents] = await Promise.all([
        eventsRepo.findByFinisherUser(user._id),
        eventsRepo.findByVolunteerRunnerId(user.runnerId),
      ]);
      const stats = buildRunnerStats({ user, events, volunteerEvents, courses: loadCourses() });
      return res.json({ ok: true, ...stats });
    } catch {
      return res.status(500).json({ ok: false, error: 'STATS_FAILED' });
    }
  });

  router.get('/me/wallet', requireUser, authLimit, async (req, res) => {
    const availability = walletAvailability(env);
    let googleUrl = '';
    const user = await getUserByRunnerId(req.fivekUser.sub);
    if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
    if (availability.google) {
      try {
        googleUrl = buildGoogleWalletSaveUrl({ runnerId: user.runnerId, env, baseUrl: walletBaseUrl(req, env) });
      } catch {
        googleUrl = '';
      }
    }
    return res.json({
      ok: true,
      runnerId: user.runnerId,
      apple: { available: availability.apple, url: '/api/5k-verde/me/wallet/apple.pkpass' },
      google: { available: Boolean(googleUrl), url: googleUrl },
    });
  });

  router.get('/me/wallet/google', requireUser, authLimit, async (req, res) => {
    const availability = walletAvailability(env);
    if (!availability.google) {
      return res.status(503).json({ ok: false, error: 'GOOGLE_WALLET_NOT_CONFIGURED' });
    }
    try {
      const user = await getUserByRunnerId(req.fivekUser.sub);
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const saveUrl = buildGoogleWalletSaveUrl({ runnerId: user.runnerId, env, baseUrl: walletBaseUrl(req, env) });
      return res.json({ ok: true, saveUrl });
    } catch (err) {
      return res.status(500).json({ ok: false, error: 'GOOGLE_WALLET_FAILED' });
    }
  });

  router.get('/me/wallet/apple.pkpass', requireUser, authLimit, async (req, res) => {
    const availability = walletAvailability(env);
    if (!availability.apple) {
      return res.status(503).json({ ok: false, error: 'APPLE_WALLET_NOT_CONFIGURED' });
    }
    try {
      const user = await getUserByRunnerId(req.fivekUser.sub);
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      const pass = await createApplePass({ runnerId: user.runnerId, env, baseUrl: walletBaseUrl(req, env) });
      const safeId = String(user.runnerId || 'runner').replace(/[^a-zA-Z0-9_-]/g, '');
      res.set('Content-Type', 'application/vnd.apple.pkpass');
      res.set('Content-Disposition', `attachment; filename="5k-verde-${safeId}.pkpass"`);
      res.set('Cache-Control', 'no-store');
      return res.send(pass);
    } catch {
      return res.status(500).json({ ok: false, error: 'APPLE_WALLET_FAILED' });
    }
  });

  router.put('/me', requireUser, async (req, res) => {
    const parsed = profileUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const update = { ...parsed.data };
    if (update.email === undefined) delete update.email;
    try {
      const user = await usersRepo.updateProfile(String(req.fivekUser.sub).toLowerCase(), update);
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return res.json({ ok: true, user: publicUser(user) });
    } catch {
      return res.status(500).json({ ok: false, error: 'PROFILE_UPDATE_FAILED' });
    }
  });

  router.post('/me/push-token', requireUser, authLimit, async (req, res) => {
    const token = String(req.body?.token || '').trim();
    const platform = String(req.body?.platform || 'android').trim().toLowerCase().slice(0, 20) || 'android';
    if (!token || token.length > 4096) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const user = await usersRepo.findByNormalizedRunnerId(String(req.fivekUser.sub).toLowerCase());
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      await pushTokensRepo.upsert({ token, normalizedRunnerId: user.normalizedRunnerId, runnerId: user.runnerId, platform });
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'PUSH_TOKEN_SAVE_FAILED' });
    }
  });

  router.delete('/me/push-token', requireUser, authLimit, async (req, res) => {
    const token = String(req.body?.token || '').trim();
    if (!token) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      await pushTokensRepo.deleteByToken(token, String(req.fivekUser.sub).toLowerCase());
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'PUSH_TOKEN_DELETE_FAILED' });
    }
  });

  router.post('/me/web-push-subscription', requireUser, authLimit, async (req, res) => {
    const sub = req.body?.subscription || {};
    const endpoint = String(sub.endpoint || '').trim();
    const p256dh = String(sub.keys?.p256dh || '').trim();
    const auth = String(sub.keys?.auth || '').trim();
    if (!endpoint || !p256dh || !auth || endpoint.length > 2048) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const user = await usersRepo.findByNormalizedRunnerId(String(req.fivekUser.sub).toLowerCase());
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      await webPushSubsRepo.upsert({
        endpoint, p256dh, auth,
        normalizedRunnerId: user.normalizedRunnerId,
        runnerId: user.runnerId,
        platform: 'web',
      });
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'WEB_PUSH_SAVE_FAILED' });
    }
  });

  router.delete('/me/web-push-subscription', requireUser, authLimit, async (req, res) => {
    const endpoint = String(req.body?.endpoint || '').trim();
    if (!endpoint) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      await webPushSubsRepo.deleteByEndpoint(endpoint, String(req.fivekUser.sub).toLowerCase());
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: 'WEB_PUSH_DELETE_FAILED' });
    }
  });

  router.put('/me/notifications', requireUser, authLimit, async (req, res) => {
    if (typeof req.body?.enabled !== 'boolean') return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    try {
      const user = await usersRepo.setPushNotificationsDisabled(String(req.fivekUser.sub).toLowerCase(), !req.body.enabled);
      if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
      return res.json({ ok: true, pushEnabled: !user.pushNotificationsDisabled, user: publicUser(user) });
    } catch {
      return res.status(500).json({ ok: false, error: 'NOTIFICATION_PREFS_FAILED' });
    }
  });

  router.put('/me/password', requireUser, async (req, res) => {
    const parsed = passwordChangeSchema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ ok: false, error: 'INVALID_BODY' });
    const user = await usersRepo.findByNormalizedRunnerIdWithPassword(String(req.fivekUser.sub).toLowerCase());
    if (!user) return res.status(404).json({ ok: false, error: 'NOT_FOUND' });
    const ok = await bcrypt.compare(String(parsed.data.currentPassword), String(user.passwordHash || ''));
    if (!ok) return res.status(401).json({ ok: false, error: 'INVALID_CREDENTIALS' });
    user.passwordHash = await bcrypt.hash(String(parsed.data.newPassword), 12);
    user.sessionVersion = Number(user.sessionVersion || 0) + 1;
    await usersRepo.saveUser(user);
    // Re-issue only the current cookie; other sessions carry the old version.
    res.cookie(COOKIE, sessionPayload(user, env), cookieOptions(env));
    return res.json({ ok: true });
  });

  return router;
}
