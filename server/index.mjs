import express from 'express';
import { createAuthRoutes } from './routes/auth.routes.mjs';
import { createPublicRoutes } from './routes/public.routes.mjs';
import { createFieldRoutes } from './routes/field.routes.mjs';
import { createPageRoutes } from './routes/pages.routes.mjs';
import { invalidatePublicApiCache } from './services/cache.service.mjs';
import { MIN_CLIENT_VERSION } from './app-version.mjs';

function compareVersions(a, b) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x - y;
  }
  return 0;
}

function isAndroidWebView(req) {
  const ua = String(req.headers['user-agent'] || '');
  if (/;\s*wv\)/i.test(ua)) return true;
  return /\bAndroid\b/i.test(ua) && /Version\/4\.0/i.test(ua);
}

export function createFiveKVerdeApiRouter(deps = {}) {
  const router = express.Router();
  const env = deps.env || process.env;
  // Reject clients older than the minimum supported version (when configured).
  router.use((req, res, next) => {
    const configuredMin = String(env.FIVEK_VERDE_MIN_CLIENT_VERSION || deps.minClientVersion || '').trim();
    // Never let a missing or stale env var allow clients older than the current release.
    const min = configuredMin && compareVersions(configuredMin, MIN_CLIENT_VERSION) >= 0 ? configuredMin : MIN_CLIENT_VERSION;
    if (!min) return next();
    const platform = String(req.headers['x-app-platform'] || '').trim().toLowerCase();
    const nativeClient = platform === 'android' || platform === 'ios' || isAndroidWebView(req);
    const v = String(req.headers['x-app-version'] || '').trim();
    if (!v) {
      // Old APK shells do not send a version; block them so they must update.
      if (nativeClient) return res.status(426).json({ ok: false, error: 'CLIENT_UPDATE_REQUIRED' });
      return next();
    }
    if (compareVersions(v, min) < 0) {
      return res.status(426).json({ ok: false, error: 'CLIENT_UPDATE_REQUIRED' });
    }
    return next();
  });
  // Public GET responses are cached in memory; clear them after any successful write
  // so admin/field changes show up right away.
  router.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.on('finish', () => {
        if (res.statusCode < 400) invalidatePublicApiCache();
      });
    }
    next();
  });
  router.use(createAuthRoutes(deps));
  router.use(createPublicRoutes(deps));
  router.use(createFieldRoutes(deps));
  return router;
}

export function createFiveKVerdePagesRouter(deps = {}) {
  return createPageRoutes(deps);
}
