import test from 'node:test';
import assert from 'node:assert/strict';
import { createEventsRepo } from './events.repo.mjs';

function query(value) {
  const q = {
    select() { return q; },
    sort() { return q; },
    lean() { return Promise.resolve(value); },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
  return q;
}

function fakeModel(seed = []) {
  const rows = seed.map((row) => ({ ...row }));
  const calls = [];
  return {
    rows,
    calls,
    findOne(filter) {
      calls.push({ op: 'findOne', filter });
      if (filter.editionNumber != null) return query(rows.find((r) => r.editionNumber === filter.editionNumber) || null);
      if (filter.draftId != null) return query(rows.find((r) => r.draftId === filter.draftId) || null);
      if (filter.date?.$gte) {
        return query(rows.find((r) => r.date >= filter.date.$gte && r.date <= filter.date.$lte) || null);
      }
      const latest = rows.slice().sort((a, b) => b.date - a.date || b.editionNumber - a.editionNumber)[0] || null;
      return query(latest);
    },
    find(filter) {
      calls.push({ op: 'find', filter });
      if (filter?.['finishers.user']) return query(rows.filter((r) => r.finishers?.some((f) => f.user === filter['finishers.user'])));
      return query(rows);
    },
    countDocuments() {
      return Promise.resolve(rows.length);
    },
    async create(data) {
      calls.push({ op: 'create', data });
      const doc = { ...data, _id: 'new-event' };
      rows.push(doc);
      return doc;
    },
  };
}

test('eventsRepo reads latest, lists, counts, and finds by edition/date/draft', async () => {
  const model = fakeModel([
    { editionNumber: 1, draftId: 'd1', date: new Date('2026-11-01'), finishers: [{ user: 'u1', timeSeconds: 1500 }] },
    { editionNumber: 2, draftId: 'd2', date: new Date('2026-11-08'), finishers: [{ user: 'u2', timeSeconds: 1400 }] },
  ]);
  const repo = createEventsRepo(model);
  assert.equal((await repo.findLatestLean()).editionNumber, 2);
  assert.equal(await repo.countEvents(), 2);
  assert.equal((await repo.listEventsLean()).length, 2);
  assert.equal((await repo.findByEditionNumber(2)).editionNumber, 2);
  assert.equal((await repo.findByEditionNumberLean(1)).draftId, 'd1');
  assert.equal((await repo.findByDraftId('d2')).editionNumber, 2);
  assert.equal((await repo.findByFinisherUser('u1')).length, 1);
  assert.equal((await repo.findByDateRange(new Date('2026-11-01'), new Date('2026-11-01'))).editionNumber, 1);
  assert.equal((await repo.findAllTimeSeconds()).length, 2);
  assert.equal(model.calls.some((c) => c.op === 'findOne' && c.filter.draftId === 'd2'), true);
});

test('eventsRepo creates, saves, and returns recalc events', async () => {
  const model = fakeModel([]);
  const repo = createEventsRepo(model);
  const created = await repo.createEvent({ editionNumber: 3, date: new Date('2026-11-15') });
  assert.equal(created.editionNumber, 3);
  let saved = false;
  await repo.saveEvent({ save: async () => { saved = true; } });
  assert.equal(saved, true);
  assert.equal((await repo.findAllForRecalc()).length, 1);
});
