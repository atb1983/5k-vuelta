import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyGoogleIdToken, googleAuthClientId } from './google-auth.service.mjs';

function b64url(value) {
  return Buffer.from(value).toString('base64url');
}

function makeToken({ kid, privateKey, claims }) {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const payload = b64url(JSON.stringify(claims));
  const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), privateKey).toString('base64url');
  return `${header}.${payload}.${signature}`;
}

function googleMockFetch(publicKey, kid) {
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' };
  return async () => ({ ok: true, headers: { get: () => null }, json: async () => ({ keys: [jwk] }) });
}

test('verifyGoogleIdToken verifies a Google ID token', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const now = 1700000000000;
  const token = makeToken({
    kid: 'k1',
    privateKey,
    claims: {
      iss: 'https://accounts.google.com',
      aud: 'client-id.apps.googleusercontent.com',
      sub: '1234567890',
      email: 'Runner@Example.com',
      email_verified: true,
      name: 'Ana Runner',
      given_name: 'Ana',
      family_name: 'Runner',
      exp: Math.floor(now / 1000) + 3600,
      iat: Math.floor(now / 1000),
    },
  });
  const identity = await verifyGoogleIdToken(token, {
    clientId: 'client-id.apps.googleusercontent.com',
    fetchImpl: googleMockFetch(publicKey, 'k1'),
    now,
  });
  assert.equal(identity.email, 'runner@example.com');
  assert.equal(identity.sub, '1234567890');
  assert.equal(identity.givenName, 'Ana');
  assert.equal(identity.familyName, 'Runner');
});

test('verifyGoogleIdToken rejects wrong audience, unverified email, expired tokens and bad signatures', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const now = 1700000000000;
  const base = {
    iss: 'accounts.google.com',
    aud: 'client-id.apps.googleusercontent.com',
    sub: '1234567890',
    email: 'runner@example.com',
    email_verified: true,
    exp: Math.floor(now / 1000) + 3600,
  };
  const fetchImpl = googleMockFetch(publicKey, 'k1');
  const tokenFor = (claims) => makeToken({ kid: 'k1', privateKey, claims });
  const opts = { clientId: 'client-id.apps.googleusercontent.com', fetchImpl, now };

  await assert.rejects(() => verifyGoogleIdToken(tokenFor({ ...base, aud: 'other' }), opts), { code: 'GOOGLE_TOKEN_INVALID' });
  await assert.rejects(() => verifyGoogleIdToken(tokenFor({ ...base, email_verified: false }), opts), { code: 'GOOGLE_TOKEN_INVALID' });
  await assert.rejects(() => verifyGoogleIdToken(tokenFor({ ...base, exp: Math.floor(now / 1000) - 1 }), opts), { code: 'GOOGLE_TOKEN_INVALID' });
  await assert.rejects(() => verifyGoogleIdToken(tokenFor({ ...base, iss: 'evil.example' }), opts), { code: 'GOOGLE_TOKEN_INVALID' });
  const tampered = `${tokenFor(base).split('.').slice(0, 2).join('.')}.bad`;
  await assert.rejects(() => verifyGoogleIdToken(tampered, opts), { code: 'GOOGLE_TOKEN_INVALID' });
});

test('googleAuthClientId prefers the 5K variable', () => {
  assert.equal(googleAuthClientId({}), '');
  assert.equal(googleAuthClientId({ GOOGLE_CLIENT_ID: 'a' }), 'a');
  assert.equal(googleAuthClientId({ FIVEK_VERDE_GOOGLE_CLIENT_ID: 'b', GOOGLE_CLIENT_ID: 'a' }), 'b');
  assert.equal(googleAuthClientId({ GOOGLE_AUTH_CLIENT_ID: 'c' }), 'c');
});
