import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createIntegrationRoutes } from './integration.routes.mjs';
import { hashIntegrationKey } from '../services/integration.service.mjs';

function query(value) {
  const q = {
    sort() { return q; },
    limit() { return q; },
    select() { return q; },
    lean() { return Promise.resolve(value); },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
  return q;
}

const SECRET = '5kv_test_secret_value_1234567890';
const KEY_ID = '0123456789abcdef';

const sampleEvent = {
  editionNumber: 7,
  courseSlug: 'ciudad-real-playa-park',
  date: new Date('2026-12-19T00:00:00.000Z'),
  timezone: 'Europe/Madrid',
  locationName: 'Ciudad Real - Playa Park',
  distanceKm: 5,
  volunteersCount: 2,
  publicStatus: 'normal',
  publicStatusMessage: '',
  simulated: false,
  status: 'published',
  finishers: [
    {
      position: 1,
      runnerIdSnapshot: 'Unknown',
      displayNameSnapshot: 'Corredor Uno',
      genderSnapshot: 'Male',
      genderPosition: 1,
      genderTotal: 1,
      ageGroupSnapshot: 'SM',
      ageGrade: 70,
      clubSnapshot: 'Club Verde',
      timeSeconds: 1200,
      paceSecondsPerKm: 240,
      isPB: true,
      isFirstTimer: false,
    },
  ],
};

function makeDeps() {
  const keyRepo = {
    async findActiveByHash(hash) {
      if (hash === hashIntegrationKey(SECRET)) return { keyId: KEY_ID, label: 'Carrerasbots', keyPrefix: '5kv_test…', keyMasked: '5kv_test_…1234', keyHash: hash, active: true };
      return null;
    },
    async touch() { return { acknowledged: true }; },
  };
  const eventsRepo = {
    async listEventsLean() { return [sampleEvent]; },
    async findPublishedByEditionNumberLean(editionNumber) { return Number(editionNumber) === 7 ? sampleEvent : null; },
  };
  const statusModel = {
    find() { return query([]); },
    findOne() { return query(null); },
  };
  return { integrationKeysRepo: keyRepo, eventsRepo, statusModel, env: {}, isDbReady: () => true };
}

async function withServer(deps, fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/5k-verde', createIntegrationRoutes(deps));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}/api/5k-verde`;
  try {
    return await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('integration endpoints reject missing or invalid API keys', async () => {
  await withServer(makeDeps(), async (base) => {
    const missing = await fetch(`${base}/integrations/events`);
    assert.equal(missing.status, 401);
    assert.deepEqual(await missing.json(), { ok: false, error: 'UNAUTHORIZED' });

    const bad = await fetch(`${base}/integrations/events`, { headers: { Authorization: 'Bearer wrong' } });
    assert.equal(bad.status, 401);
  });
});

test('integration events list returns statuses, past events and upcoming Saturdays', async () => {
  await withServer(makeDeps(), async (base) => {
    const res = await fetch(`${base}/integrations/events`, { headers: { Authorization: `Bearer ${SECRET}` } });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.counts.events, 1);
    assert.equal(data.counts.eventsReturned, 1);
    assert.ok(data.counts.upcoming >= 1);
    assert.ok(Array.isArray(data.items));
    assert.ok(data.items.some((item) => item.editionNumber === 7 && item.hasResults === true));
    assert.ok(data.items.some((item) => item.type === 'scheduled' && item.externalId.startsWith('5k-verde:ciudad-real-playa-park:')));
    const cancelled = await fetch(`${base}/integrations/events?status=cancelled`, { headers: { Authorization: `Bearer ${SECRET}` } });
    assert.equal(cancelled.status, 200);
    const cancelledData = await cancelled.json();
    assert.equal(cancelledData.counts.events, 0);
    assert.ok(cancelledData.upcoming.every((item) => item.publicStatus === 'cancelled'));
  });
});

test('integration event detail and results expose public results without private fields', async () => {
  await withServer(makeDeps(), async (base) => {
    const res = await fetch(`${base}/integrations/events/7?courseSlug=ciudad-real-playa-park`, { headers: { Authorization: `Bearer ${SECRET}` } });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.event.editionNumber, 7);
    assert.equal(data.resultsCount, 1);
    assert.equal(data.results[0].displayName, 'Corredor Uno');
    assert.equal(data.results[0].position, 1);
    assert.equal(data.results[0].timeSeconds, 1200);
    assert.equal(data.results[0].paceSecondsPerKm, 240);
    assert.equal(data.results[0].email, undefined);
    assert.equal(data.results[0].runnerId, null);

    const resultsRes = await fetch(`${base}/integrations/results?courseSlug=ciudad-real-playa-park`, { headers: { Authorization: `Bearer ${SECRET}` } });
    assert.equal(resultsRes.status, 200);
    const resultsData = await resultsRes.json();
    assert.equal(resultsData.items.length, 1);
    assert.equal(resultsData.items[0].resultsCount, 1);
    assert.equal(resultsData.items[0].results[0].timeSeconds, 1200);

    const missing = await fetch(`${base}/integrations/events/999`, { headers: { Authorization: `Bearer ${SECRET}` } });
    assert.equal(missing.status, 404);
  });
});
