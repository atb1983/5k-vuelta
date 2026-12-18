import test from 'node:test';
import assert from 'node:assert/strict';
import { profileUpdateSchema, forgotPasswordSchema } from './profile.schemas.mjs';

test('profileUpdateSchema enforces model-aligned limits', () => {
  assert.equal(profileUpdateSchema.safeParse({ firstName: 'a'.repeat(60) }).success, true);
  assert.equal(profileUpdateSchema.safeParse({ firstName: 'a'.repeat(61) }).success, false);
  assert.equal(profileUpdateSchema.safeParse({ lastName: 'a'.repeat(61) }).success, false);
  assert.equal(profileUpdateSchema.safeParse({ club: 'a'.repeat(80) }).success, true);
  assert.equal(profileUpdateSchema.safeParse({ club: 'a'.repeat(81) }).success, false);
  assert.equal(profileUpdateSchema.safeParse({ email: `${'a'.repeat(245)}@example.com` }).success, false);
});

test('profileUpdateSchema allows clearing email and rejects unsupported fields', () => {
  const cleared = profileUpdateSchema.safeParse({ email: '' });
  assert.equal(cleared.success, true);
  assert.equal(cleared.data.email, null);
  assert.equal(profileUpdateSchema.safeParse({ email: null }).data.email, null);
  assert.equal(profileUpdateSchema.safeParse({ firstName: 'Ana' }).data.email, undefined);
  assert.equal(profileUpdateSchema.safeParse({ marketingOptIn: true }).success, false);
});

test('forgotPasswordSchema accepts runnerId or email up to 254 chars', () => {
  const parsed = forgotPasswordSchema.safeParse({ identifier: 'runner1' });
  assert.equal(parsed.success, true);
  assert.equal(forgotPasswordSchema.safeParse({ identifier: 'a', email: `${'a'.repeat(250)}@example.com` }).success, false);
  assert.equal(forgotPasswordSchema.safeParse({ identifier: 'runner1', runnerId: '', email: '' }).success, true);
});
