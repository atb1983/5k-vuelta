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

function makeDeps(overrides = {}) {
  const keyRepo = {
    async findActiveByHash(hash) {
      if (hash === hashIntegrationKey(SECRET)) return { keyId: KEY_ID, label: 'Carrerasbots', keyPrefix: '5kv_test…', keyMasked: '5kv_test_…1234', keyHash: hash, active: true };
      return null;
    },
    async touch() { return { acknowledged: true }; },
    ...(overrides.integrationKeysRepo || {}),
  };
  const eventsRepo = {
    async listEventsLean() { return [sampleEvent]; },
    async findPublishedByEditionNumberLean(editionNumber) { return Number(editionNumber) === 7 ? sampleEvent : null; },
  };
  const statusModel = {
    find() { return query([]); },
    findOne() { return query(null); },
  };
  const deps = {
    integrationKeysRepo: keyRepo,
    auditRepo: { async createLog() { return { ok: true }; } },
    eventsRepo: { ...eventsRepo, ...(overrides.eventsRepo || {}) },
    statusModel,
    env: {},
    isDbReady: () => true,
  };
  if (overrides.requireAdminFieldAuth) deps.requireAdminFieldAuth = overrides.requireAdminFieldAuth;
  return deps;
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

test('admin integration key creation validates labels and enforces limits', async () => {
  const stored = [];
  let activeCount = 1;
  let totalCount = 1;
  const keyRepo = {
    async countActive() { return activeCount; },
    async countAll() { return totalCount; },
    async findActiveByLabel(label) {
      return stored.find((k) => k.active && k.label.toLowerCase() === String(label).toLowerCase()) || null;
    },
    async create(doc) {
      activeCount += 1;
      totalCount += 1;
      const row = {
        id: doc.keyId,
        label: doc.label,
        keyPrefix: doc.keyPrefix,
        keyMasked: doc.keyMasked,
        active: true,
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
        requestCount: 0,
        revokedAt: null,
      };
      stored.push(row);
      return row;
    },
  };
  const allowAdmin = (req, _res, next) => {
    req.fivekField = { scope: 'admin', runnerId: 'admin1' };
    next();
  };
  await withServer(makeDeps({ integrationKeysRepo: keyRepo, requireAdminFieldAuth: allowAdmin }), async (base) => {
    const post = (body) => fetch(`${base}/admin/integration-keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    let res = await post({ label: '  Carreras   bots  ' });
    assert.equal(res.status, 201);
    let data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.key.label, 'Carreras bots');
    assert.match(data.key.key, /^5kv_/);

    res = await post({ label: 'CARRERAS BOTS' });
    assert.equal(res.status, 409);
    assert.equal((await res.json()).error, 'LABEL_IN_USE');

    res = await post({ label: 'Carreras <bots>' });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'LABEL_INVALID_CHARS');

    res = await post({ label: ' A ' });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'LABEL_TOO_SHORT');

    res = await post({ label: 'a'.repeat(81) });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'LABEL_TOO_LONG');

    res = await post({ label: 123 });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'INVALID_BODY');

    activeCount = 10;
    totalCount = 10;
    res = await post({ label: 'Otra app' });
    assert.equal(res.status, 409);
    data = await res.json();
    assert.equal(data.error, 'ACTIVE_KEYS_LIMIT');
    assert.equal(data.maxActive, 10);

    activeCount = 1;
    totalCount = 50;
    res = await post({ label: 'Otra app' });
    assert.equal(res.status, 409);
    data = await res.json();
    assert.equal(data.error, 'TOTAL_KEYS_LIMIT');
    assert.equal(data.maxTotal, 50);
  });
});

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

    const simEvent = { ...sampleEvent, editionNumber: 8, date: new Date('2026-12-12T00:00:00.000Z'), simulated: true, finishers: [] };
    await withServer(makeDeps({ eventsRepo: { async listEventsLean() { return [sampleEvent, simEvent]; } } }), async (simBase) => {
      const hidden = await (await fetch(`${simBase}/integrations/events?scope=past`, { headers: { Authorization: `Bearer ${SECRET}` } })).json();
      assert.ok(!hidden.items.some((item) => item.date === '2026-12-12'));
      const shown = await (await fetch(`${simBase}/integrations/events?scope=past&includeSimulated=1`, { headers: { Authorization: `Bearer ${SECRET}` } })).json();
      assert.equal(shown.counts.events, 2);
      const past = shown.items.find((item) => item.date === '2026-12-12');
      assert.ok(past);
      assert.equal(past.simulated, true);
    });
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
