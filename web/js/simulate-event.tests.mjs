import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSimulatedFinishers } from './simulate-event.js';

test('buildSimulatedFinishers creates ordered unique runners with increasing times', () => {
  const finishers = buildSimulatedFinishers();
  assert.equal(finishers.length, 8);
  assert.deepEqual(finishers.map((f) => f.position), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(new Set(finishers.map((f) => f.runnerId)).size, 8);
  assert.equal(finishers[0].runnerId, 'SIM01');
  assert.equal(finishers[0].tokenCode, '5KVERDE:SIM01');
  for (let i = 1; i < finishers.length; i++) {
    assert.ok(finishers[i].timeSeconds > finishers[i - 1].timeSeconds);
  }
  assert.ok(finishers.every((f) => f.isUnknown === true));
  assert.ok(finishers.every((f) => Number.isInteger(f.timeSeconds) && f.timeSeconds > 0));
});

test('buildSimulatedFinishers bounds the requested count', () => {
  assert.equal(buildSimulatedFinishers(3).length, 3);
  assert.equal(buildSimulatedFinishers(0).length, 8);
  assert.equal(buildSimulatedFinishers(999).length, 8);
});
