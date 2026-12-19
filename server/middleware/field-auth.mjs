import { verifyUserToken, isTokenValidForUser } from '../services/auth.service.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';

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
  async function loadSessionUser(req) {
    const sessionToken = getCookie(req, '5kverde_session');
    const session = verifyUserToken(sessionToken, resolveEnv());
    if (!session?.sub) return null;
    const user = await usersRepo.findByNormalizedRunnerId(String(session.sub).toLowerCase());
    if (!user || !isTokenValidForUser(session, user)) return null;
    return user;
  }

  async function requireAnyUser(req, res, next) {
    try {
      const user = await loadSessionUser(req);
      if (user) {
        req.fivekField = { scope: 'user', runnerId: user.runnerId, via: 'session' };
        return next();
      }
    } catch { /* fall through to 401 */ }
    return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
  }

  async function requireFieldAuth(req, res, next) {
    try {
      const user = await loadSessionUser(req);
      if (user && (user.isVolunteer === true || user.isAdmin === true || user.isRaceDirector === true)) {
        const scope = user.isAdmin === true ? 'admin' : (user.isRaceDirector === true ? 'race_director' : 'volunteer');
        req.fivekField = { scope, runnerId: user.runnerId, via: 'session' };
        return next();
      }
    } catch { /* fall through to 401 */ }
    return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
  }

  async function requireAdminFieldAuth(req, res, next) {
    try {
      const user = await loadSessionUser(req);
      if (user && user.isAdmin === true) {
        req.fivekField = { scope: 'admin', runnerId: user.runnerId, via: 'session' };
        return next();
      }
    } catch { /* fall through to 401 */ }
    return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
  }

  async function requireRaceDirectorFieldAuth(req, res, next) {
    try {
      const user = await loadSessionUser(req);
      if (user && (user.isAdmin === true || user.isRaceDirector === true)) {
        req.fivekField = { scope: user.isAdmin === true ? 'admin' : 'race_director', runnerId: user.runnerId, via: 'session' };
        return next();
      }
    } catch { /* fall through to 401 */ }
    return res.status(401).json({ ok: false, error: 'UNAUTHORIZED' });
  }

  return { requireAnyUser, requireFieldAuth, requireAdminFieldAuth, requireRaceDirectorFieldAuth };
}

const defaultAuth = createFieldAuthMiddleware();
export const requireAnyUser = defaultAuth.requireAnyUser;
export const requireFieldAuth = defaultAuth.requireFieldAuth;
export const requireAdminFieldAuth = defaultAuth.requireAdminFieldAuth;
export const requireRaceDirectorFieldAuth = defaultAuth.requireRaceDirectorFieldAuth;
