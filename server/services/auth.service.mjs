import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { usersRepo } from '../repositories/users.repo.mjs';

function b64url(input) { return Buffer.from(input).toString('base64url'); }
function unb64url(input) { return Buffer.from(String(input), 'base64url').toString('utf8'); }
function secret(env) { return String(env.FIVEK_VERDE_JWT_SECRET || '').trim(); }

export function signUserToken(payload, env) {
  const key = secret(env);
  if (!key) throw new Error('JWT_SECRET_MISSING');
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', key).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyUserToken(token, env) {
  const key = secret(env);
  if (!key) return null;
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', key).update(body).digest('base64url');
  const a = Buffer.from(sig); const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(unb64url(body));
    if (!payload?.sub) return null;
    if (payload.exp && Date.now() > Number(payload.exp)) return null;
    return payload;
  } catch { return null; }
}

export function isTokenValidForUser(payload, user) {
  if (!payload || !user) return false;
  const sub = String(payload.sub || '').toLowerCase();
  const norm = String(user.normalizedRunnerId || '').toLowerCase();
  if (!sub || sub !== norm) return false;
  return Number(payload.sv || 0) === Number(user.sessionVersion || 0);
}

export function cookieOptions(env) {
  const isProd = String(env.NODE_ENV || '') === 'production';
  return { httpOnly: true, sameSite: 'lax', secure: isProd, path: '/', maxAge: 1000 * 60 * 60 * 24 * 30 };
}

export function publicUser(u) {
  if (!u) return null;
  const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
  return {
    runnerId: u.runnerId,
    firstName: u.firstName || '',
    lastName: u.lastName || '',
    displayName: (u.showFullName && fullName) ? fullName : `@${u.runnerId}`,
    showFullName: !!u.showFullName,
    email: u.email || null,
    club: u.club || '',
    gender: u.gender || '',
    birthYear: u.birthYear ?? null,
    isAdmin: !!u.isAdmin,
    isVolunteer: !!u.isVolunteer,
    isRaceDirector: !!u.isRaceDirector,
    totalRuns: u.totalRuns || 0,
    pbSeconds: u.pbSeconds ?? null,
    pushNotificationsDisabled: !!u.pushNotificationsDisabled,
    commPrefs: {
      results: u?.commPrefs?.results !== false,
      reminders: u?.commPrefs?.reminders !== false,
      volunteer: u?.commPrefs?.volunteer !== false,
      news: u?.commPrefs?.news !== false,
    },
    dismissedNoticeKeys: Array.isArray(u.dismissedNoticeKeys) ? u.dismissedNoticeKeys.slice(-400) : [],
  };
}

function generateRunnerId() {
  // Short, human-friendly ID. Collision checked by caller.
  const n = crypto.randomInt(100000, 999999);
  return `V${n}`;
}

async function allocateRunnerId() {
  for (let i = 0; i < 20; i++) {
    const runnerId = generateRunnerId();
    const exists = await usersRepo.findByNormalizedRunnerId(runnerId.toLowerCase());
    if (!exists) return runnerId;
  }
  const err = new Error('RUNNER_ID_ALLOC_FAILED');
  err.code = 'RUNNER_ID_ALLOC_FAILED';
  throw err;
}

export async function registerUser({ email, password }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const exists = await usersRepo.findByEmail(normalizedEmail);
  if (exists) { const err = new Error('EMAIL_TAKEN'); err.code = 'EMAIL_TAKEN'; throw err; }
  const runnerId = await allocateRunnerId();
  const normalizedRunnerId = runnerId.toLowerCase();
  const passwordHash = await bcrypt.hash(String(password), 12);
  const verificationToken = crypto.randomBytes(32).toString('hex');
  const user = await usersRepo.createUser({
    runnerId,
    normalizedRunnerId,
    email: normalizedEmail,
    passwordHash,
    emailVerified: false,
    emailVerificationTokenHash: sha256(verificationToken),
    emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  if (user && typeof user === 'object') user.verificationToken = verificationToken;
  return user;
}

export async function verifyEmailToken(token) {
  const hash = sha256(String(token || ''));
  const user = await usersRepo.findByVerificationTokenHash(hash);
  if (!user) return null;
  if (!user.emailVerificationExpiresAt || new Date(user.emailVerificationExpiresAt) < new Date()) return null;
  await usersRepo.updateProfile(user.normalizedRunnerId, {
    emailVerified: true,
    emailVerificationTokenHash: null,
    emailVerificationExpiresAt: null,
  });
  return user;
}

export async function authenticateUser({ email, password }) {
  const identifier = String(email || '').trim().toLowerCase();
  let user = null;
  if (identifier.includes('@')) {
    user = await usersRepo.findByEmailWithPassword(identifier);
  }
  // Fallback for legacy accounts without email (runnerId login).
  if (!user) {
    user = await usersRepo.findByNormalizedRunnerIdWithPassword(identifier);
  }
  if (!user) return null;
  const ok = await bcrypt.compare(String(password), String(user.passwordHash || ''));
  if (!ok) return null;
  // Require email verification for accounts that have a pending verification token.
  if (user.emailVerificationTokenHash) {
    const err = new Error('EMAIL_NOT_VERIFIED');
    err.code = 'EMAIL_NOT_VERIFIED';
    throw err;
  }
  return typeof user.toObject === 'function' ? user.toObject() : user;
}

export async function authenticateGoogleUser({ email, sub = '', givenName = '', familyName = '', name = '' } = {}) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const googleSub = String(sub || '').trim();
  if (!normalizedEmail) throw new Error('GOOGLE_TOKEN_INVALID');
  // Match by Google subject first to avoid email-based account takeover.
  let existing = googleSub ? await usersRepo.findByGoogleSub(googleSub) : null;
  if (!existing) existing = await usersRepo.findByEmail(normalizedEmail);
  if (existing) {
    // Prevent a different Google account from taking over an already-linked account.
    if (googleSub && existing.googleSub && existing.googleSub !== googleSub) {
      throw new Error('GOOGLE_ACCOUNT_MISMATCH');
    }
    // Link Google subject to an email/password account on first Google login.
    if (googleSub && !existing.googleSub) {
      try { await usersRepo.updateProfile(existing.normalizedRunnerId, { googleSub }); } catch {}
      existing.googleSub = googleSub;
    }
    return { user: existing, created: false };
  }
  // Google accounts get a random local password; they sign in with Google.
  const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
  const runnerId = await allocateRunnerId();
  const normalizedRunnerId = runnerId.toLowerCase();
  const safeFirst = String(givenName || name || '').trim().slice(0, 60);
  const safeLast = String(familyName || '').trim().slice(0, 60);
  try {
    const user = await usersRepo.createUser({
      runnerId,
      normalizedRunnerId,
      email: normalizedEmail,
      googleSub: googleSub || null,
      passwordHash,
      firstName: safeFirst,
      lastName: safeLast,
    });
    return { user, created: true };
  } catch (err) {
    // A concurrent Google sign-in may have created the same email first.
    const again = (googleSub && await usersRepo.findByGoogleSub(googleSub)) || await usersRepo.findByEmail(normalizedEmail);
    if (again) return { user: again, created: false };
    throw err;
  }
}

export async function getUserByRunnerId(runnerId) {
  const normalizedRunnerId = String(runnerId || '').trim().toLowerCase();
  return usersRepo.findByNormalizedRunnerId(normalizedRunnerId);
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export async function createPasswordResetToken({ runnerId, email, identifier }) {
  const id = String(identifier || '').trim();
  const normalizedRunnerId = String(runnerId || id || '').trim().toLowerCase();
  const normalizedEmail = String(email || (id.includes('@') ? id : '') || '').trim().toLowerCase();
  const or = [];
  if (normalizedRunnerId) or.push({ normalizedRunnerId });
  if (normalizedEmail) or.push({ email: normalizedEmail });
  if (!or.length) return null;
  // Only issue a reset when we can match a concrete account with an email.
  const user = await usersRepo.findForPasswordReset(or);
  if (!user) return null;
  // If identifier was an email, require exact email match to the found account.
  if (normalizedEmail && String(user.email || '').toLowerCase() !== normalizedEmail) return null;
  const rawToken = crypto.randomBytes(32).toString('hex');
  user.resetPasswordTokenHash = sha256(rawToken);
  user.resetPasswordExpiresAt = new Date(Date.now() + 1000 * 60 * 60); // 1h
  await usersRepo.saveUser(user);
  return { token: rawToken, user: user.toObject() };
}

export async function resetPasswordWithToken({ token, newPassword }) {
  const tokenHash = sha256(String(token || ''));
  const user = await usersRepo.findByResetTokenHash(tokenHash);
  if (!user) return null;
  user.passwordHash = await bcrypt.hash(String(newPassword), 12);
  user.sessionVersion = Number(user.sessionVersion || 0) + 1;
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpiresAt = null;
  await usersRepo.saveUser(user);
  return user.toObject();
}
