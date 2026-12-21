import crypto from 'node:crypto';

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
let _cachedKeys = { keys: [], expiresAt: 0 };

function invalid() {
  const err = new Error('GOOGLE_TOKEN_INVALID');
  err.code = 'GOOGLE_TOKEN_INVALID';
  return err;
}

function decodeJsonPart(part) {
  try {
    return JSON.parse(Buffer.from(String(part || ''), 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
}

async function fetchGoogleKeys(fetchImpl, now) {
  const useCache = fetchImpl === globalThis.fetch;
  if (useCache && _cachedKeys.keys.length && now < _cachedKeys.expiresAt) return _cachedKeys.keys;
  let res;
  try {
    res = await fetchImpl(GOOGLE_CERTS_URL, { headers: { Accept: 'application/json' } });
  } catch {
    throw invalid();
  }
  if (!res?.ok) throw invalid();
  const data = await res.json().catch(() => null);
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  if (!keys.length) throw invalid();
  if (useCache) {
    const maxAge = Number(String(res.headers?.get?.('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
    _cachedKeys = { keys, expiresAt: now + Math.max(60, Math.min(maxAge, 24 * 3600)) * 1000 };
  }
  return keys;
}

export function clearGoogleKeyCache() {
  _cachedKeys = { keys: [], expiresAt: 0 };
}

export function googleAuthClientId(env = {}) {
  let value = String(env.FIVEK_VERDE_GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_ID || env.GOOGLE_AUTH_CLIENT_ID || '').trim();
  value = value.replace(/^['"]+|['"]+$/g, '').replace(/;+$/g, '').trim();
  return value;
}

export async function verifyGoogleIdToken(credential, { clientId, fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  if (!clientId) throw new Error('GOOGLE_AUTH_NOT_CONFIGURED');
  const token = String(credential || '').trim();
  const parts = token.split('.');
  if (parts.length !== 3 || token.length > 8192) throw invalid();
  const [headerPart, payloadPart, signaturePart] = parts;
  const header = decodeJsonPart(headerPart);
  const claims = decodeJsonPart(payloadPart);
  if (header?.alg !== 'RS256' || !header?.kid) throw invalid();
  if (!GOOGLE_ISSUERS.has(String(claims?.iss || ''))) throw invalid();
  const aud = Array.isArray(claims?.aud) ? claims.aud : [claims?.aud];
  if (!aud.map(String).includes(String(clientId))) throw invalid();
  const expMs = Number(claims?.exp) * 1000;
  if (!Number.isFinite(expMs) || expMs <= now) throw invalid();
  if (claims?.nbf && Number(claims.nbf) * 1000 > now + 60_000) throw invalid();
  if (claims?.email_verified !== true && claims?.email_verified !== 'true') throw invalid();
  const email = String(claims?.email || '').trim().toLowerCase();
  const sub = String(claims?.sub || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !sub) throw invalid();

  const keys = await fetchGoogleKeys(fetchImpl, now);
  const jwk = keys.find((k) => k?.kid === header.kid && k?.kty === 'RSA');
  if (!jwk) throw invalid();
  let publicKey;
  try {
    publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  } catch {
    throw invalid();
  }
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${headerPart}.${payloadPart}`), publicKey, Buffer.from(signaturePart, 'base64url'));
  if (!ok) throw invalid();

  return {
    sub,
    email,
    name: String(claims?.name || '').trim().slice(0, 120),
    givenName: String(claims?.given_name || '').trim().slice(0, 60),
    familyName: String(claims?.family_name || '').trim().slice(0, 60),
  };
}
