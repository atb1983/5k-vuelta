import { verifyFieldToken } from '../services/field-auth.service.mjs';
import { verifyUserToken, isTokenValidForUser } from '../services/auth.service.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';

function getBearer(req) {
  const h = String(req.headers?.authorization || '');
  if (h.toLowerCase().startsWith('bearer ')) return h.slice(7).trim();
  return '';
}

function getCookie(req, name) {
  const header = String(req.headers?.cookie || '');
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

export function createFieldAuthMiddleware(env) {
  const resolveEnv = () => env || process.env;
  async function requireFieldAuth(req, res, next) {
    const token = getBearer(req);
    const payload = verifyFieldToken(token, resolveEnv());
    if (payload) {
      req.fivekField = payload;
      return next();
    }
    // Allow a logged-in site user with volunteer/admin/race-director role (no PIN).
    try {
      const sessionToken = getCookie(req, '5kverde_session');
      const session = verifyUserToken(sessionToken, resolveEnv());
      if (session?.sub) {
        const user = await usersRepo.findByNormalizedRunnerId(String(session.sub).toLowerCase());
        if (user && isTokenValidForUser(session, user) && (user.isVolunteer === true || user.isAdmin === true || user.isRaceDirector === true)) {
          const scope = user.isAdmin === true ? 'admin' : (user.isRaceDirector === true ? 'race_director' : 'volunteer');
          req.fivekField = { scope, runnerId: user.runnerId, via: 'session' };
          return next();
        }
      }
    } catch { /* fall through to 401 */ }
    return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
  }
  async function requireAdminFieldAuth(req, res, next) {
    const token = getBearer(req);
    const payload = verifyFieldToken(token, resolveEnv());
    if (payload && payload.scope === 'admin') {
      req.fivekField = payload;
      return next();
    }
    // Allow a logged-in site user with isAdmin=true to use admin endpoints without a field PIN.
    try {
      const sessionToken = getCookie(req, '5kverde_session');
      const session = verifyUserToken(sessionToken, resolveEnv());
      if (session?.sub) {
        const user = await usersRepo.findByNormalizedRunnerId(String(session.sub).toLowerCase());
        if (user && isTokenValidForUser(session, user) && user.isAdmin === true) {
          req.fivekField = { scope: 'admin', runnerId: user.runnerId, via: 'session' };
          return next();
        }
      }
    } catch { /* fall through to 401 */ }
    return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
  }
  async function requireRaceDirectorFieldAuth(req, res, next) {
    const token = getBearer(req);
    const payload = verifyFieldToken(token, resolveEnv());
    if (payload && (payload.scope === 'admin' || payload.scope === 'race_director')) {
      req.fivekField = payload;
      return next();
    }
    try {
      const sessionToken = getCookie(req, '5kverde_session');
      const session = verifyUserToken(sessionToken, resolveEnv());
      if (session?.sub) {
        const user = await usersRepo.findByNormalizedRunnerId(String(session.sub).toLowerCase());
        if (user && isTokenValidForUser(session, user) && (user.isAdmin === true || user.isRaceDirector === true)) {
          req.fivekField = { scope: user.isAdmin === true ? 'admin' : 'race_director', runnerId: user.runnerId, via: 'session' };
          return next();
        }
      }
    } catch { /* fall through to 401 */ }
    return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
  }
  return { requireFieldAuth, requireAdminFieldAuth, requireRaceDirectorFieldAuth };
}

const defaultAuth = createFieldAuthMiddleware();
export const requireFieldAuth = defaultAuth.requireFieldAuth;
export const requireAdminFieldAuth = defaultAuth.requireAdminFieldAuth;
export const requireRaceDirectorFieldAuth = defaultAuth.requireRaceDirectorFieldAuth;
