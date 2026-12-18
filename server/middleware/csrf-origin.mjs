import crypto from 'node:crypto';

function allowedOrigin(env) {
  return new Set(String(env.APP_BASE_URL || '').split(',').map((s) => s.trim()).filter(Boolean));
}

function checkOrigin(req, env, allowed) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const origin = String(req.headers.origin || '');
  if (allowed.size > 0) return Boolean(origin && allowed.has(origin));
  if (env.NODE_ENV === 'production') return false;
  try {
    const host = req.headers.host;
    return Boolean(origin && host && new URL(origin).host === host);
  } catch {
    return false;
  }
}

// Origin-only guard (kept for simple mounts and tests).
export function createOriginGuard(env = process.env) {
  const allowed = allowedOrigin(env);
  return function originGuard(req, res, next) {
    if (checkOrigin(req, env, allowed)) return next();
    return res.status(403).json({ ok: false, error: 'CSRF_ORIGIN' });
  };
}

// Standalone CSRF: signed time-limited token plus origin check.
export function createStandaloneCsrf(env = process.env) {
  const allowed = allowedOrigin(env);
  const secret = String(env.FIVEK_VERDE_JWT_SECRET || '') || crypto.randomBytes(32).toString('hex');
  const ttlMs = 2 * 60 * 60 * 1000;

  function sign(payload) {
    return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  }

  function issue(_req, res) {
    const payload = `${Date.now()}.${crypto.randomBytes(16).toString('hex')}`;
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, csrfToken: `${payload}.${sign(payload)}` });
  }

  function validToken(token) {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return false;
    const [ts, random, sig] = parts;
    const issuedAt = Number(ts);
    if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > ttlMs || issuedAt > Date.now() + 60_000) return false;
    const expected = sign(`${ts}.${random}`);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  function guard(req, res, next) {
    if (!checkOrigin(req, env, allowed)) return res.status(403).json({ ok: false, error: 'CSRF_ORIGIN' });
    const method = String(req.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
    if (!validToken(req.headers['x-csrf-token'])) {
      return res.status(403).json({ ok: false, error: 'CSRF_TOKEN_INVALID' });
    }
    return next();
  }

  return { issue, guard };
}
