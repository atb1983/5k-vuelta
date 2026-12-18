import test from 'node:test';
import assert from 'node:assert/strict';
import { SIMULATED_RUNNERS, seedSimulatedRunners } from './simulate.service.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';

test('simulated runners include gender, age, club and milestone base runs', () => {
  assert.equal(SIMULATED_RUNNERS.length, 8);
  assert.ok(SIMULATED_RUNNERS.some((r) => r.gender === 'Female'));
  assert.ok(SIMULATED_RUNNERS.some((r) => r.gender === 'Male'));
  assert.ok(SIMULATED_RUNNERS.every((r) => Number.isInteger(r.birthYear) && r.birthYear >= 1900));
  const totals = SIMULATED_RUNNERS.map((r) => r.baseRuns + 1);
  for (const milestone of [10, 25, 50, 100, 250, 500]) assert.ok(totals.includes(milestone));
  assert.ok(totals.includes(1));
});

test('seedSimulatedRunners upserts demo profiles and refuses real SIM accounts', async () => {
  const originalFind = usersRepo.findByNormalizedRunnerId;
  const originalUpsert = usersRepo.upsertSimulatedRunner;
  const saved = [];
  try {
    usersRepo.findByNormalizedRunnerId = async () => null;
    usersRepo.upsertSimulatedRunner = async (profile) => { saved.push(profile); return profile; };
    const result = await seedSimulatedRunners();
    assert.equal(result.runners, 8);
    assert.equal(saved.length, 8);
    assert.ok(saved.every((p) => p.simulated === true && p.normalizedRunnerId === p.runnerId.toLowerCase()));
    assert.ok(saved.every((p) => typeof p.passwordHash === 'string' && p.passwordHash.length > 20));
    assert.ok(saved.every((p) => p.gender === 'Male' || p.gender === 'Female'));

    usersRepo.findByNormalizedRunnerId = async () => ({ runnerId: 'SIM01', simulated: false });
    await assert.rejects(() => seedSimulatedRunners(), (err) => err.code === 'SIM_ID_CONFLICT');
  } finally {
    usersRepo.findByNormalizedRunnerId = originalFind;
    usersRepo.upsertSimulatedRunner = originalUpsert;
  }
});
