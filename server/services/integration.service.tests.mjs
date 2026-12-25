import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bearerTokenFromRequest,
  buildPublishedEventItem,
  buildScheduledEventItem,
  effectivePublicStatus,
  generateIntegrationKeyMaterial,
  hashIntegrationKey,
  normalizeIntegrationKeyLabel,
  upcomingSaturdays,
  validateIntegrationKeyLabel,
} from './integration.service.mjs';

test('integration key material is random, prefixed and stored only as a hash', () => {
  const a = generateIntegrationKeyMaterial();
  const b = generateIntegrationKeyMaterial();
  assert.match(a.secret, /^5kv_[A-Za-z0-9_-]{40,}$/);
  assert.notEqual(a.secret, b.secret);
  assert.notEqual(a.keyId, b.keyId);
  assert.notEqual(a.keyHash, a.secret);
  assert.equal(a.keyHash, hashIntegrationKey(a.secret));
  assert.equal(a.keyHash.length, 64);
  assert.ok(a.keyMasked.includes('…'));
});

test('integration key labels normalize whitespace and reject invalid characters', () => {
  assert.equal(normalizeIntegrationKeyLabel('  Carreras   bots  '), 'Carreras bots');
  assert.deepEqual(validateIntegrationKeyLabel('  Carreras   bots  '), { ok: true, label: 'Carreras bots' });
  assert.equal(validateIntegrationKeyLabel('Carrerasbots / 5K').ok, true);
  assert.equal(validateIntegrationKeyLabel('A').code, 'LABEL_TOO_SHORT');
  assert.equal(validateIntegrationKeyLabel('a'.repeat(81)).code, 'LABEL_TOO_LONG');
  assert.equal(validateIntegrationKeyLabel('Carreras <bots>').code, 'LABEL_INVALID_CHARS');
  assert.equal(validateIntegrationKeyLabel('Carreras\u0000bots').code, 'LABEL_INVALID_CHARS');
});

test('bearerTokenFromRequest parses only the Authorization Bearer header', () => {
  assert.equal(bearerTokenFromRequest({ headers: { authorization: 'Bearer abc123' } }), 'abc123');
  assert.equal(bearerTokenFromRequest({ headers: { authorization: 'bearer   xyz ' } }), 'xyz');
  assert.equal(bearerTokenFromRequest({ headers: { authorization: 'Basic abc' } }), '');
  assert.equal(bearerTokenFromRequest({ headers: {} }), '');
});

test('upcomingSaturdays returns inclusive Saturdays in ascending order', () => {
  const dates = upcomingSaturdays(new Date('2026-12-23T12:00:00Z'), 3);
  assert.deepEqual(dates, ['2026-12-26', '2027-01-02', '2027-01-09']);
  assert.deepEqual(upcomingSaturdays(new Date('2026-12-26T00:00:00Z'), 1), ['2026-12-26']);
});

test('effectivePublicStatus uses event override then status record', () => {
  assert.deepEqual(effectivePublicStatus({ publicStatus: 'cancelled', publicStatusMessage: 'Lluvia' }, { state: 'warning', message: 'x' }), { state: 'cancelled', message: 'Lluvia' });
  assert.deepEqual(effectivePublicStatus({ publicStatus: 'normal' }, { state: 'warning', message: 'Barro' }), { state: 'warning', message: 'Barro' });
  assert.deepEqual(effectivePublicStatus({ publicStatus: 'normal' }, null), { state: 'normal', message: '' });
});

test('event and scheduled items expose race-like public fields without PII', () => {
  const event = {
    editionNumber: 12,
    courseSlug: 'ciudad-real-playa-park',
    date: new Date('2026-12-19T00:00:00.000Z'),
    locationName: 'Ciudad Real - Playa Park',
    distanceKm: 5,
    publicStatus: 'warning',
    publicStatusMessage: 'Salida retrasada',
    finishers: [{ position: 1, timeSeconds: 1200 }],
  };
  const item = buildPublishedEventItem(event, { course: { slug: 'ciudad-real-playa-park', name: 'Ciudad Real - Playa Park', distanceKm: 5 } });
  assert.equal(item.date, '2026-12-19');
  assert.equal(item.externalId, '5k-verde:ciudad-real-playa-park:2026-12-19');
  assert.equal(item.editionNumber, 12);
  assert.equal(item.nombre, '5K La Vuelta Verde #12 · Ciudad Real - Playa Park');
  assert.equal(item.municipio, 'Ciudad Real');
  assert.equal(item.publicStatus, 'warning');
  assert.equal(item.statusMessage, 'Salida retrasada');
  assert.equal(item.estado, 'confirmada');
  assert.equal(item.hasResults, true);
  assert.equal(item.finishersCount, 1);
  assert.equal(item.resultPath, '/api/5k-verde/integrations/events/12?courseSlug=ciudad-real-playa-park');

  const cancelled = buildScheduledEventItem({
    course: { slug: 'ciudad-real-playa-park', name: 'Ciudad Real - Playa Park', distanceKm: 5 },
    date: '2026-12-26',
    statusRecord: { state: 'cancelled', message: 'Cancelada' },
  });
  assert.equal(cancelled.type, 'scheduled');
  assert.equal(cancelled.editionNumber, null);
  assert.equal(cancelled.estado, 'cancelada');
  assert.equal(cancelled.publicStatus, 'cancelled');
  assert.equal(cancelled.resultPath, null);
});
