import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuditRepo } from './audit.repo.mjs';

test('auditRepo creates logs and lists recent bounded entries', async () => {
  const calls = [];
  const Model = {
    async create(entry) {
      calls.push(['create', entry]);
      return entry;
    },
    find(query) {
      calls.push(['find', query]);
      return {
        sort(sort) {
          calls.push(['sort', sort]);
          return {
            limit(limit) {
              calls.push(['limit', limit]);
              return {
                async lean() {
                  return [{ _id: 'audit-1', action: 'event.sync', createdAt: new Date('2026-01-03T10:00:00Z') }];
                },
              };
            },
          };
        },
      };
    },
  };
  const repo = createAuditRepo(Model);
  await repo.createLog({ action: 'event.sync', summary: 'Synced event #42' });
  const rows = await repo.listRecent(500);
  assert.equal(rows[0].action, 'event.sync');
  assert.deepEqual(calls[0], ['create', { action: 'event.sync', summary: 'Synced event #42' }]);
  assert.deepEqual(calls[1], ['find', {}]);
  assert.deepEqual(calls[2], ['sort', { createdAt: -1 }]);
  assert.deepEqual(calls[3], ['limit', 100]);

  await repo.listRecent(0);
  assert.deepEqual(calls[6], ['limit', 50]);
});

test('auditRepo prunes entries older than the retention window', async () => {
  const filters = [];
  const Model = { deleteMany(filter) { filters.push(filter); return Promise.resolve({ deletedCount: 3 }); } };
  const repo = createAuditRepo(Model);
  const now = new Date('2026-06-01T00:00:00.000Z');
  const result = await repo.pruneOlderThan(30, now);
  assert.equal(result.deletedCount, 3);
  assert.equal(filters[0].createdAt.$lt.toISOString(), '2026-05-02T00:00:00.000Z');
  await repo.pruneOlderThan(0, now);
  assert.equal(filters[1].createdAt.$lt.toISOString(), '2026-05-31T00:00:00.000Z');
  await repo.pruneOlderThan('bad', now);
  assert.equal(filters[2].createdAt.$lt.toISOString(), '2025-12-03T00:00:00.000Z');
});
