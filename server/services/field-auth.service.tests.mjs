import test from 'node:test';
import assert from 'node:assert/strict';
import { signFieldToken, verifyFieldToken, verifyPin } from './field-auth.service.mjs';

const env = { FIVEK_VERDE_FIELD_TOKEN_SECRET: 'test-secret-1234567890' };

test('sign/verify field token round trip', () => {
  const token = signFieldToken({ scope: 'volunteer', runnerId: 'A1', exp: Date.now() + 60_000 }, env);
  const payload = verifyFieldToken(token, env);
  assert.equal(payload.scope, 'volunteer');
  assert.equal(payload.runnerId, 'A1');
});

test('verifyFieldToken rejects bad token', () => {
  assert.equal(verifyFieldToken('bad.token', env), null);
  assert.equal(verifyFieldToken('', env), null);
});

test('verifyPin distinguishes admin and volunteer', () => {
  const env2 = { ...env, FIVEK_VERDE_ADMIN_PIN: 'admin-pin', FIVEK_VERDE_VOLUNTEER_PIN: 'vol-pin' };
  assert.deepEqual(verifyPin('admin-pin', env2), { scope: 'admin' });
  assert.deepEqual(verifyPin('vol-pin', env2), { scope: 'volunteer' });
  assert.equal(verifyPin('nope', env2), null);
  assert.equal(verifyPin('', env2), null);
  assert.equal(verifyPin('x', {}), null);
});
