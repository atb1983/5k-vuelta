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