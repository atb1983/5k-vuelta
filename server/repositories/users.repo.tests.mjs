import test from 'node:test';
import assert from 'node:assert/strict';
import { createUsersRepo } from './users.repo.mjs';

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
    findOne(filter, projection) {
      calls.push({ op: 'findOne', filter, projection });
      if (filter?.resetPasswordTokenHash) return query(rows.find((row) => row.resetPasswordTokenHash === filter.resetPasswordTokenHash) || rows[0] || null);
      if (filter?.$or) {
        const keys = new Set(filter.$or.flatMap((part) => Object.values(part).map((v) => String(v).toLowerCase())));
        return query(rows.find((row) => keys.has(String(row.normalizedRunnerId)) || keys.has(String(row.email).toLowerCase())) || null);
      }
      const key = Object.entries(filter).find(([k]) => !k.startsWith('$'))?.[1];
      return query(rows.find((row) => row.normalizedRunnerId === key) || null);
    },
    find(filter, projection) {
      calls.push({ op: 'find', filter, projection });
      if (filter?.normalizedRunnerId?.$in) {
        const ids = new Set(filter.normalizedRunnerId.$in);
        return query(rows.filter((row) => ids.has(row.normalizedRunnerId)));
      }
      return query(rows);
    },
    countDocuments() {
      return Promise.resolve(rows.length);
    },
    async create(data) {
      calls.push({ op: 'create', data });
      const doc = { ...data, _id: 'new-user' };
      rows.push(doc);
      return { ...doc, toObject: () => ({ ...doc }) };
    },
    findOneAndUpdate(filter, update) {
      calls.push({ op: 'findOneAndUpdate', filter, update });
      const row = rows.find((item) => item.normalizedRunnerId === filter.normalizedRunnerId);
      if (!row) return query(null);
      Object.assign(row, update.$set);
      return query({ ...row });
    },
  };
}

test('usersRepo finds, creates, and updates runner documents', async () => {
  const model = fakeModel([{ runnerId: 'Ana', normalizedRunnerId: 'ana', sessionVersion: 2 }]);
  const repo = createUsersRepo(model);
  const found = await repo.findByNormalizedRunnerId('ana');
  assert.equal(found.runnerId, 'Ana');
  assert.equal((await repo.findAuthState('ana')).sessionVersion, 2);
  const created = await repo.createUser({ runnerId: 'Luis', normalizedRunnerId: 'luis', passwordHash: 'hash' });
  assert.equal(created.runnerId, 'Luis');
  assert.equal((await repo.countUsers()), 2);
  const updated = await repo.updateProfile('luis', { club: 'Verde' });
  assert.equal(updated.club, 'Verde');
  assert.equal(model.calls.find((c) => c.op === 'create').data.passwordHash, 'hash');
});

test('usersRepo upsertSimulatedRunner sets simulated once and uses upsert options', async () => {
  let captured = null;
  const Model = {
    findOneAndUpdate(filter, update, options) {
      captured = { filter, update, options };
      return { lean: async () => ({ runnerId: 'SIM01', simulated: true }) };
    },
  };
  const repo = createUsersRepo(Model);
  await repo.upsertSimulatedRunner({
    runnerId: 'SIM01', normalizedRunnerId: 'sim01', passwordHash: 'hash', simulated: true, gender: 'Female', simulatedBaseRuns: 9,
  });
  assert.equal(captured.filter.normalizedRunnerId, 'sim01');
  assert.equal(captured.filter.simulated, true);
  assert.equal(captured.update.$set.simulated, true);
  assert.equal(captured.update.$setOnInsert.simulated, undefined);
  assert.equal(captured.update.$setOnInsert.passwordHash, 'hash');
  assert.equal(captured.options.upsert, true);
  assert.equal(captured.options.returnDocument, 'after');
});

test('usersRepo counts club participants and volunteers with a safe regex', async () => {
  let captured = null;
  const Model = {
    aggregate(pipeline) {
      captured = pipeline;
      return Promise.resolve([{ participants: 12, volunteers: 3 }]);
    },
  };
  const repo = createUsersRepo(Model);
  const stats = await repo.getClubMemberStats('Club A+B (test)');
  assert.deepEqual(stats, { participants: 12, volunteers: 3 });
  assert.equal(captured[0].$match.simulated.$ne, true);
  assert.equal(captured[0].$match.club.$regex.test('  club a+b (test) '), true);
  assert.equal(captured[0].$match.club.$regex.test('Club A+B (test) extra'), false);
  assert.deepEqual(await repo.getClubMemberStats('   '), { participants: 0, volunteers: 0 });
});

test('usersRepo handles batch lookups, field runners, reset queries, and saves', async () => {
  const model = fakeModel([
    { runnerId: 'Ana', normalizedRunnerId: 'ana', email: 'ana@example.com' },
    { runnerId: 'Luis', normalizedRunnerId: 'luis', email: '' },
  ]);
  const repo = createUsersRepo(model);
  const batch = await repo.findByNormalizedRunnerIds(['ana', 'luis']);
  assert.equal(batch.length, 2);
  assert.deepEqual(await repo.findByNormalizedRunnerIds([]), []);
  assert.equal((await repo.listFieldRunners()).length, 2);
  const resetTarget = await repo.findForPasswordReset([{ normalizedRunnerId: 'ana' }]);
  assert.equal(resetTarget.runnerId, 'Ana');
  const tokenTarget = await repo.findByResetTokenHash('hash');
  assert.equal(tokenTarget.runnerId, 'Ana');
  const all = await repo.findAllForRecalc();
  assert.equal(all.length, 2);
  let saved = false;
  await repo.saveUser({ save: async () => { saved = true; } });
  assert.equal(saved, true);
});
