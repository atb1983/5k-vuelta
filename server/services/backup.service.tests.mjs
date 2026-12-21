import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  parseFiveKBackup,
  restoreFiveKBackup,
  summarizeFiveKBackup,
} from './backup.service.mjs';

function sampleBackup() {
  return {
    app: '5k-la-vuelta-verde',
    format: 'ejson',
    exportedAt: '2026-12-20T00:00:00.000Z',
    database: '5k-verde',
    collections: {
      fivek_verde_users: [
        { _id: 'u1', runnerId: 'V123456', normalizedRunnerId: 'v123456', passwordHash: 'hash' },
      ],
      fivek_verde_events: [{ _id: 'e1', editionNumber: 1 }],
    },
  };
}

function fakeDb() {
  const store = { fivek_verde_users: [{ _id: 'old' }], fivek_verde_events: [] };
  return {
    store,
    collection(name) {
      return {
        async countDocuments() { return store[name]?.length || 0; },
        find() { return { async toArray() { return [...(store[name] || [])]; } }; },
        async deleteMany() { store[name] = []; },
        async insertMany(docs) { store[name] = [...docs]; },
      };
    },
  };
}

test('parseFiveKBackup accepts gzip and plain full backups', () => {
  const raw = Buffer.from(JSON.stringify(sampleBackup()));
  const fromJson = parseFiveKBackup(raw);
  const fromGzip = parseFiveKBackup(zlib.gzipSync(raw));
  assert.equal(fromJson.collections.fivek_verde_users[0].passwordHash, 'hash');
  assert.deepEqual(summarizeFiveKBackup(fromGzip), {
    collections: { fivek_verde_users: 1, fivek_verde_events: 1 },
    totalDocs: 2,
    exportedAt: '2026-12-20T00:00:00.000Z',
  });
});

test('parseFiveKBackup rejects partial admin exports and bad collections', () => {
  const adminExport = { app: '5k-la-vuelta-verde', exportedAt: 'x', collections: { fivek_verde_users: [] } };
  assert.throws(() => parseFiveKBackup(Buffer.from(JSON.stringify(adminExport))), { code: 'RESTORE_INVALID_BACKUP' });

  const noPasswords = sampleBackup();
  delete noPasswords.collections.fivek_verde_users[0].passwordHash;
  assert.throws(() => parseFiveKBackup(Buffer.from(JSON.stringify(noPasswords))), { code: 'RESTORE_INCOMPLETE_BACKUP' });

  const badName = sampleBackup();
  badName.collections.other_collection = [];
  assert.throws(() => parseFiveKBackup(Buffer.from(JSON.stringify(badName))), { code: 'RESTORE_INVALID_BACKUP' });

  assert.throws(() => parseFiveKBackup(Buffer.from('not json')), { code: 'RESTORE_INVALID_BACKUP' });
  assert.throws(() => parseFiveKBackup(Buffer.alloc(0)), { code: 'RESTORE_FILE_REQUIRED' });
});

test('restoreFiveKBackup replaces collections and dry-run leaves data alone', async () => {
  const parsed = parseFiveKBackup(Buffer.from(JSON.stringify(sampleBackup())));
  const db = fakeDb();
  const dry = await restoreFiveKBackup(db, parsed, { dryRun: true });
  assert.equal(dry.dryRun, true);
  assert.equal(db.store.fivek_verde_users[0]._id, 'old');
  assert.deepEqual(dry.existing, { fivek_verde_users: 1, fivek_verde_events: 0 });

  const result = await restoreFiveKBackup(db, parsed);
  assert.equal(result.dryRun, false);
  assert.equal(result.totalDocs, 2);
  assert.equal(db.store.fivek_verde_users.length, 1);
  assert.equal(db.store.fivek_verde_users[0]._id, 'u1');
  assert.equal(db.store.fivek_verde_events.length, 1);
});

test('restoreFiveKBackup rolls back to the snapshot when an insert fails', async () => {
  const parsed = parseFiveKBackup(Buffer.from(JSON.stringify(sampleBackup())));
  const original = { fivek_verde_users: [{ _id: 'old-user' }], fivek_verde_events: [{ _id: 'old-event' }] };
  const store = { fivek_verde_users: [...original.fivek_verde_users], fivek_verde_events: [...original.fivek_verde_events] };
  let injected = false;
  const db = {
    store,
    collection(name) {
      return {
        async countDocuments() { return store[name]?.length || 0; },
        find() { return { async toArray() { return [...(store[name] || [])]; } }; },
        async deleteMany() { store[name] = []; },
        async insertMany(docs) {
          store[name] = [...docs];
          if (name === 'fivek_verde_events' && !injected) {
            injected = true;
            throw new Error('INSERT_FAILED');
          }
        },
      };
    },
  };
  await assert.rejects(() => restoreFiveKBackup(db, parsed), /INSERT_FAILED/);
  assert.deepEqual(store.fivek_verde_users, original.fivek_verde_users);
  assert.deepEqual(store.fivek_verde_events, original.fivek_verde_events);
});
