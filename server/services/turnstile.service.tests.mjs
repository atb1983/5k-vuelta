import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyTurnstileToken } from './turnstile.service.mjs';

test('Turnstile skips in development when secret is missing', async () => {
  const result = await verifyTurnstileToken({ token: '', env: { NODE_ENV: 'development' } });
  assert.equal(result.ok, true);
  assert.equal(result.skipped, true);
});

test('Turnstile skips in development when site key is missing so no widget can render', async () => {
  const result = await verifyTurnstileToken({
    token: '',
    env: { NODE_ENV: 'development', TURNSTILE_SECRET_KEY: 'secret-only' },
  });
  assert.equal(result.ok, true);
  assert.equal(result.skipped, true);
});

test('Turnstile fails closed in production without secret or site key', async () => {
  const noSecret = await verifyTurnstileToken({ token: '', env: { NODE_ENV: 'production' } });
  assert.equal(noSecret.ok, false);
  assert.equal(noSecret.error, 'TURNSTILE_NOT_CONFIGURED');
  const noSiteKey = await verifyTurnstileToken({
    token: '',
    env: { NODE_ENV: 'production', TURNSTILE_SECRET_KEY: 'secret-only' },
  });
  assert.equal(noSiteKey.ok, false);
  assert.equal(noSiteKey.error, 'TURNSTILE_NOT_CONFIGURED');
});
