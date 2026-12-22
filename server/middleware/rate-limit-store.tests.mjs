import test from 'node:test';
import assert from 'node:assert/strict';
import { createMongoRateLimitStore, createRateLimitStore } from './rate-limit-store.mjs';

function fakeModel({ readyState = 1, doc = null } = {}) {
  const calls = [];
  return {
    calls,
    db: { readyState },
    findOneAndUpdate(filter, update, options) {
      calls.push({ filter, update, options });
      return {
        lean: async () => doc,
      };
    },
    deleteMany(filter) {
      calls.push({ op: 'deleteMany', filter });
      return Promise.resolve({ deletedCount: 1 });
    },
  };
}

test('mongo rate limit store increments atomically with an expiry window', async () => {
  const model = fakeModel({ doc: { _id: 'key', count: 3, resetAt: new Date(2_000) } });
  const store = createMongoRateLimitStore(model);
  const result = await store.increment('key', { windowMs: 60_000, now: 1_000 });
  assert.deepEqual(result, { count: 3, resetAt: 2_000 });
  const call = model.calls[0];
  assert.deepEqual(call.filter, { _id: 'key' });
  assert.equal(call.options.upsert, true);
  assert.equal(call.options.returnDocument, 'after');
  assert.ok(Array.isArray(call.update));
  await store.reset();
  assert.equal(model.calls.at(-1).op, 'deleteMany');
});

test('mongo rate limit store fails fast when the database is not connected', async () => {
  const model = fakeModel({ readyState: 0 });
  const store = createMongoRateLimitStore(model);
  await assert.rejects(() => store.increment('key'), /RATE_LIMIT_STORE_UNAVAILABLE/);
  assert.equal(model.calls.length, 0);
});

test('createRateLimitStore only enables Mongo when configured', () => {
  assert.equal(createRateLimitStore({}), null);
  assert.equal(createRateLimitStore({ FIVEK_VERDE_RATE_LIMIT_STORE: 'memory' }), null);
  assert.ok(createRateLimitStore({ FIVEK_VERDE_RATE_LIMIT_STORE: 'mongo' }));
});
