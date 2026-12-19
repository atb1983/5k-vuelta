import crypto from 'node:crypto';

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}
function unb64url(input) {
  return Buffer.from(String(input), 'base64url').toString('utf8');
}

function secret(env) {
  return String(env.FIVEK_VERDE_FIELD_TOKEN_SECRET || env.FIVEK_VERDE_JWT_SECRET || '').trim();
}

export function signFieldToken(payload, env) {
  const key = secret(env);
  if (!key) throw new Error('FIELD_TOKEN_SECRET_MISSING');
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', key).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyFieldToken(token, env) {
  const key = secret(env);
  if (!key) return null;
  const raw = String(token || '');
  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', key).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(unb64url(body));
    if (!payload || typeof payload !== 'object') return null;
    if (!payload.exp || !Number.isFinite(Number(payload.exp)) || Date.now() > Number(payload.exp)) return null;
    if (payload.scope !== 'volunteer' && payload.scope !== 'admin') return null;
    return payload;
  } catch {
    return null;
  }
}

function timingSafeEqualText(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function isFieldAuthConfigured(env = process.env) {
  return Boolean(String(env.FIVEK_VERDE_ADMIN_PIN || '').trim() || String(env.FIVEK_VERDE_VOLUNTEER_PIN || '').trim());
}

export function verifyPin(pin, env) {
  const input = String(pin || '').trim();
  if (!input) return null;
  const volunteer = String(env.FIVEK_VERDE_VOLUNTEER_PIN || '').trim();
  const admin = String(env.FIVEK_VERDE_ADMIN_PIN || '').trim();
  if (admin && timingSafeEqualText(input, admin)) return { scope: 'admin' };
  if (volunteer && timingSafeEqualText(input, volunteer)) return { scope: 'volunteer' };
  return null;
}