import test from 'node:test';
import assert from 'node:assert/strict';
import { createTtlCache, publicApiCache, invalidatePublicApiCache } from './cache.service.mjs';

test('ttl cache returns a value within its ttl and expires after it', async () => {
  let t = 1000;
  const cache = createTtlCache({ now: () => t });
  let calls = 0;
  const load = async () => { calls += 1; return { n: calls }; };

  assert.deepEqual(await cache.wrap('k', 100, load), { n: 1 });
  t = 1050;
  assert.deepEqual(await cache.wrap('k', 100, load), { n: 1 });
  assert.equal(calls, 1);

  t = 1200;
  assert.deepEqual(await cache.wrap('k', 100, load), { n: 2 });
  assert.equal(calls, 2);
});

test('ttl cache deduplicates concurrent loads for the same key', async () => {
  const cache = createTtlCache();
  let calls = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const loader = async () => { calls += 1; await gate; return 'value'; };

  const p1 = cache.wrap('same', 1000, loader);
  const p2 = cache.wrap('same', 1000, loader);
  release();
  const [a, b] = await Promise.all([p1, p2]);
  assert.equal(a, 'value');
  assert.equal(b, 'value');
  assert.equal(calls, 1);
});

test('ttl cache does not cache failed loads and can be cleared', async () => {
  const cache = createTtlCache();
  let calls = 0;
  await assert.rejects(cache.wrap('bad', 1000, async () => { calls += 1; throw new Error('boom'); }));
  await assert.rejects(cache.wrap('bad', 1000, async () => { calls += 1; throw new Error('boom'); }));
  assert.equal(calls, 2);
  assert.equal(cache.get('bad'), undefined);

  cache.set('a', 1, 1000);
  cache.set('b', 2, 1000);
  cache.deletePrefix('a');
  assert.equal(cache.get('a'), undefined);
  assert.equal(cache.get('b'), 2);
  cache.clear();
  assert.equal(cache.get('b'), undefined);
});

test('public cache invalidation clears shared entries', () => {
  publicApiCache.set('summary:foo', { ok: true }, 1000);
  invalidatePublicApiCache();
  assert.equal(publicApiCache.get('summary:foo'), undefined);
});
