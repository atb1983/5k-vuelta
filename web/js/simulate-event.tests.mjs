import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSimulatedFinishers, SIMULATED_FINISHER_COUNT, SIMULATED_RUNNER_RANGE } from './simulate-event.js';

test('buildSimulatedFinishers creates ordered unique runners with increasing times', () => {
  const finishers = buildSimulatedFinishers();
  assert.equal(finishers.length, SIMULATED_FINISHER_COUNT);
  assert.equal(finishers.length, 16);
  assert.equal(SIMULATED_RUNNER_RANGE, 'SIM01–SIM16');
  assert.deepEqual(finishers.map((f) => f.position), finishers.map((_, i) => i + 1));
  assert.equal(new Set(finishers.map((f) => f.runnerId)).size, finishers.length);
  assert.equal(finishers[0].runnerId, 'SIM01');
  assert.equal(finishers[0].tokenCode, '5KVERDE:SIM01');
  assert.equal(finishers.at(-1).runnerId, 'SIM16');
  assert.equal(finishers.at(-1).tokenCode, '5KVERDE:SIM16');
  for (let i = 1; i < finishers.length; i++) {
    assert.ok(finishers[i].timeSeconds > finishers[i - 1].timeSeconds);
  }
  assert.ok(finishers.every((f) => f.isUnknown === true));
  assert.ok(finishers.every((f) => Number.isInteger(f.timeSeconds) && f.timeSeconds > 0));
});

test('buildSimulatedFinishers bounds the requested count', () => {
  assert.equal(buildSimulatedFinishers(3).length, 3);
  assert.equal(buildSimulatedFinishers(0).length, 16);
  assert.equal(buildSimulatedFinishers(999).length, 16);
});
