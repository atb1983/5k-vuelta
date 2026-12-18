import test from 'node:test';
import assert from 'node:assert/strict';
import { syncEventSchema, adminEventUpdateSchema, isValidEventDate, isValidCalendarDate } from './sync.schemas.mjs';

test('syncEventSchema accepts valid draft payload and preserves metadata fields', () => {
  const parsed = syncEventSchema.safeParse({
    draftId: 'draft_123',
    editionNumber: 1,
    date: '2026-06-13T08:00:00.000Z',
    timezone: 'Europe/Madrid',
    locationName: 'Playa Park, Ciudad Real',
    distanceKm: 5,
    volunteersCount: 3,
    finishers: [
      { position: 1, runnerId: 'A1002966', timeSeconds: 1200 },
      { position: 2, isUnknown: true, timeSeconds: 1300 },
    ],
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.locationName, 'Playa Park, Ciudad Real');
  assert.equal(parsed.data.distanceKm, 5);
  assert.equal(parsed.data.timezone, 'Europe/Madrid');
});

test('syncEventSchema rejects bad payloads and invalid dates', () => {
  assert.equal(syncEventSchema.safeParse({ editionNumber: 0, finishers: [] }).success, false);
  const base = { draftId: 'd1', editionNumber: 1, finishers: [] };
  assert.equal(syncEventSchema.safeParse({ ...base, date: 'not-a-date' }).success, false);
  assert.equal(syncEventSchema.safeParse({ ...base, date: '2026-02-31' }).success, false);
  assert.equal(syncEventSchema.safeParse({ ...base, date: '2026-06-13' }).success, true);
  assert.equal(syncEventSchema.safeParse({ ...base, date: '2026-06-13T25:00:00Z' }).success, false);
  assert.equal(syncEventSchema.safeParse({ ...base, date: '2026-06-13T08:00:00.000Z', distanceKm: 0 }).success, false);
});

test('adminEventUpdateSchema does not require draftId', () => {
  const parsed = adminEventUpdateSchema.safeParse({
    editionNumber: 3,
    date: '2026-06-13T08:00:00.000Z',
    finishers: [{ position: 1, timeSeconds: 1200 }],
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.courseSlug, undefined);
  assert.equal(adminEventUpdateSchema.safeParse({ editionNumber: 3, date: 'bad', finishers: [] }).success, false);
});

test('date helpers reject impossible calendar dates', () => {
  assert.equal(isValidCalendarDate('2026-12-12'), true);
  assert.equal(isValidCalendarDate('2026-13-01'), false);
  assert.equal(isValidEventDate('2026-12-12T08:00:00+02:00'), true);
  assert.equal(isValidEventDate('2026-12-12T08:00:00'), false);
});
