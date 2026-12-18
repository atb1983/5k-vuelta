import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSchema, loginSchema, runnerIdSchema } from './auth.schemas.mjs';

test('registerSchema accepts valid email registration without a Turnstile token', () => {
  const parsed = registerSchema.safeParse({
    email: 'runner@example.com',
    password: 'password123',
    acceptTerms: true,
    turnstileToken: '',
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.turnstileToken, '');
  assert.equal(registerSchema.safeParse({ email: 'runner@example.com', password: 'password123', acceptTerms: true }).success, true);
});

test('registerSchema rejects invalid email, passwords and missing terms', () => {
  assert.equal(registerSchema.safeParse({ email: 'bad', password: 'password123', acceptTerms: true }).success, false);
  assert.equal(registerSchema.safeParse({ email: 'runner@example.com', password: 'short', acceptTerms: true }).success, false);
  assert.equal(registerSchema.safeParse({ email: 'runner@example.com', password: 'password123', acceptTerms: false }).success, false);
  assert.equal(runnerIdSchema.safeParse('runner_1-test').success, true);
});

test('loginSchema accepts email and password', () => {
  assert.equal(loginSchema.safeParse({ email: 'runner@example.com', password: 'secret' }).success, true);
  assert.equal(loginSchema.safeParse({ email: 'ab', password: 'secret' }).success, false);
});
