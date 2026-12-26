import crypto from 'node:crypto';

function allowedOrigin(env) {
  return new Set(String(env.APP_BASE_URL || '').split(',').map((s) => s.trim()).filter(Boolean));
}

function getCookie(req, name) {
  const header = String(req.headers?.cookie || '');
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return '';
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
// Token is bound to the current session cookie value (or anonymous) so a token
// issued for one session cannot be reused in another.
export function createStandaloneCsrf(env = process.env) {
  const allowed = allowedOrigin(env);
  const secret = String(env.FIVEK_VERDE_JWT_SECRET || '') || crypto.randomBytes(32).toString('hex');
  const ttlMs = 2 * 60 * 60 * 1000;
  const sessionCookieName = String(env.FIVEK_VERDE_SESSION_COOKIE || '5kverde_session');

  function sign(payload) {
    return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  }

  function sessionBind(req) {
    const session = getCookie(req, sessionCookieName);
    return crypto.createHash('sha256').update(session).digest('base64url').slice(0, 16);
  }

  function issue(req, res) {
    const payload = `${Date.now()}.${crypto.randomBytes(16).toString('hex')}.${sessionBind(req)}`;
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, csrfToken: `${payload}.${sign(payload)}` });
  }

  function validToken(token, req) {
    const parts = String(token || '').split('.');
    if (parts.length !== 4) return false;
    const [ts, random, bind, sig] = parts;
    const issuedAt = Number(ts);
    if (!Number.isFinite(issuedAt) || Date.now() - issuedAt > ttlMs || issuedAt > Date.now() + 60_000) return false;
    if (!random || !bind || bind !== sessionBind(req)) return false;
    const expected = sign(`${ts}.${random}.${bind}`);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  function guard(req, res, next) {
    if (!checkOrigin(req, env, allowed)) return res.status(403).json({ ok: false, error: 'CSRF_ORIGIN' });
    const method = String(req.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
    if (!validToken(req.headers['x-csrf-token'], req)) {
      return res.status(403).json({ ok: false, error: 'CSRF_TOKEN_INVALID' });
    }
    return next();
  }

  return { issue, guard };
}
