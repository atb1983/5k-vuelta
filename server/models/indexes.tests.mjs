import test from 'node:test';
import assert from 'node:assert/strict';
import { FiveKVerdeUser } from './FiveKVerdeUser.mjs';
import { FiveKVerdeEvent } from './FiveKVerdeEvent.mjs';
import { FiveKVerdeAuditLog } from './FiveKVerdeAuditLog.mjs';
import { FiveKVerdeRateLimit } from './FiveKVerdeRateLimit.mjs';
import { FiveKVerdeIntegrationKey } from './FiveKVerdeIntegrationKey.mjs';

function hasIndex(schema, predicate) {
  return schema.indexes().some(([fields]) => predicate(fields));
}

test('5K models declare the expected query and retention indexes', () => {
  assert.ok(hasIndex(FiveKVerdeUser.schema, (f) => f.normalizedRunnerId === 1));
  assert.ok(hasIndex(FiveKVerdeUser.schema, (f) => f.email === 1));
  assert.ok(hasIndex(FiveKVerdeUser.schema, (f) => f.simulated === 1));
  assert.ok(hasIndex(FiveKVerdeEvent.schema, (f) => f.editionNumber === 1));
  assert.ok(hasIndex(FiveKVerdeEvent.schema, (f) => f.draftId === 1));
  assert.ok(hasIndex(FiveKVerdeEvent.schema, (f) => f.date === -1 && f.editionNumber === -1));
  assert.ok(hasIndex(FiveKVerdeAuditLog.schema, (f) => f.createdAt === -1));
  assert.ok(hasIndex(FiveKVerdeAuditLog.schema, (f) => f.targetType === 1 && f.targetId === 1));
  assert.ok(hasIndex(FiveKVerdeRateLimit.schema, (f) => f.resetAt === 1));
  assert.ok(hasIndex(FiveKVerdeIntegrationKey.schema, (f) => f.keyHash === 1));
  assert.ok(hasIndex(FiveKVerdeIntegrationKey.schema, (f) => f.keyId === 1));
  assert.ok(hasIndex(FiveKVerdeIntegrationKey.schema, (f) => f.active === 1 && f.createdAt === -1));
});
