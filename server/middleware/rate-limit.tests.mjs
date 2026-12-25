import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimpleRateLimit, resetSimpleRateLimits } from './rate-limit.mjs';

function invoke(mw, req) {
  const state = { status: 200, body: null, headers: {}, next: false };
  const res = {
    setHeader(k, v) { state.headers[k] = v; },
    status(code) {
      state.status = code;
      return { json(body) { state.body = body; } };
    },
  };
  mw(req, res, () => { state.next = true; });
  return state;
}

test('rate limiter allows up to max then returns 429 with Retry-After', () => {
  resetSimpleRateLimits();
  const mw = createSimpleRateLimit({ windowMs: 60_000, max: 2, keyPrefix: 'test' });
  assert.equal(invoke(mw, { ip: '1.1.1.1' }).next, true);
  assert.equal(invoke(mw, { ip: '1.1.1.1' }).next, true);
  const blocked = invoke(mw, { ip: '1.1.1.1' });
  assert.equal(blocked.next, false);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error, 'RATE_LIMITED');
  assert.ok(Number(blocked.headers['Retry-After']) >= 1);
  assert.equal(invoke(mw, { ip: '2.2.2.2' }).next, true);
  resetSimpleRateLimits();
});

function invokeAsync(mw, req) {
  return new Promise((resolve) => {
    const state = { status: 200, body: null, headers: {}, next: false };
    const res = {
      setHeader(k, v) { state.headers[k] = v; },
      status(code) {
        state.status = code;
        return { json(body) { state.body = body; } };
      },
    };
    mw(req, res, () => { state.next = true; });
    setImmediate(() => resolve(state));
  });
}

test('rate limiter calls onLimited only when a request is blocked', () => {
  resetSimpleRateLimits();
  let limited = 0;
  const mw = createSimpleRateLimit({ windowMs: 60_000, max: 1, keyPrefix: 'limited-hook', onLimited: () => { limited++; } });
  assert.equal(invoke(mw, { ip: '5.5.5.5' }).next, true);
  assert.equal(limited, 0);
  assert.equal(invoke(mw, { ip: '5.5.5.5' }).status, 429);
  assert.equal(limited, 1);
  assert.equal(invoke(mw, { ip: '5.5.5.5' }).status, 429);
  assert.equal(limited, 2);
  resetSimpleRateLimits();
});

test('rate limiter can bucket requests by a custom key instead of IP', () => {
  resetSimpleRateLimits();
  const mw = createSimpleRateLimit({
    windowMs: 60_000,
    max: 1,
    keyPrefix: 'custom-key',
    getKey: (req) => req.integrationKey?.id || '',
  });
  assert.equal(invoke(mw, { ip: '1.1.1.1', integrationKey: { id: 'key-a' } }).next, true);
  assert.equal(invoke(mw, { ip: '2.2.2.2', integrationKey: { id: 'key-a' } }).status, 429);
  assert.equal(invoke(mw, { ip: '2.2.2.2', integrationKey: { id: 'key-b' } }).next, true);
  resetSimpleRateLimits();
});

test('rate limiter uses a shared store and falls back to memory on failure', async () => {
  resetSimpleRateLimits();
  const entries = new Map();
  const store = {
    async increment(key, { windowMs, now }) {
      const current = entries.get(key);
      const entry = !current || current.resetAt <= now
        ? { count: 1, resetAt: now + windowMs }
        : { count: current.count + 1, resetAt: current.resetAt };
      entries.set(key, entry);
      return entry;
    },
  };
  const mw = createSimpleRateLimit({ windowMs: 60_000, max: 2, keyPrefix: 'shared', store });
  assert.equal((await invokeAsync(mw, { ip: '3.3.3.3' })).next, true);
  assert.equal((await invokeAsync(mw, { ip: '3.3.3.3' })).next, true);
  const blocked = await invokeAsync(mw, { ip: '3.3.3.3' });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error, 'RATE_LIMITED');
  assert.ok(Number(blocked.headers['Retry-After']) >= 1);

  const broken = { increment: async () => { throw new Error('STORE_DOWN'); } };
  const fallback = createSimpleRateLimit({ windowMs: 60_000, max: 1, keyPrefix: 'fallback', store: broken });
  assert.equal((await invokeAsync(fallback, { ip: '4.4.4.4' })).next, true);
  assert.equal((await invokeAsync(fallback, { ip: '4.4.4.4' })).status, 429);
  resetSimpleRateLimits();
});
