#!/usr/bin/env node
/**
 * Restore a backup created by scripts/backup-mongo.mjs.
 * WARNING: this replaces (deletes and re-inserts) every collection in the file.
 * Existing indexes are kept. Always test on a test database first.
 *
 * Usage:
 *   node scripts/restore-mongo.mjs --file backups/5k-verde-backup-....json.gz [--db 5k-verde] [--uri "$MONGO_URI"] --dry-run
 *   node scripts/restore-mongo.mjs --file backups/5k-verde-backup-....json.gz [--db 5k-verde] [--uri "$MONGO_URI"] --yes
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { EJSON } from 'bson';
import { connectFiveKDatabase, disconnectFiveKDatabase, getFiveKDb } from '../server/db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env'), override: false });

const COLLECTION_NAME = /^fivek_verde_[a-z_]+$/;

function arg(name, fallback = '') {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  return process.argv[i + 1] ?? fallback;
}

const file = arg('file', '');
const dryRun = process.argv.includes('--dry-run');
const confirmed = process.argv.includes('--yes');
const dbName = String(arg('db', process.env.FIVEK_VERDE_MONGO_DB || '5k-verde')).trim() || '5k-verde';
const uri = String(arg('uri', process.env.FIVEK_VERDE_MONGO_URI || process.env.FIVEK_VERDE_MONGODB_URI || process.env.MONGO_URI || process.env.MONGODB_URI || '')).trim();

if (!file) {
  console.error('Missing --file <backup.json.gz>.');
  process.exit(2);
}
if (!uri) {
  console.error('Missing MongoDB URI. Set MONGO_URI / FIVEK_VERDE_MONGODB_URI or pass --uri.');
  process.exit(2);
}
let parsed;
try {
  const buf = fs.readFileSync(path.resolve(file));
  const text = file.endsWith('.gz') ? zlib.gunzipSync(buf).toString('utf8') : buf.toString('utf8');
  parsed = EJSON.parse(text, { relaxed: false });
  if (!parsed || typeof parsed !== 'object' || !parsed.collections || typeof parsed.collections !== 'object') {
    throw new Error('INVALID_BACKUP_FILE');
  }
  for (const name of Object.keys(parsed.collections)) {
    if (!COLLECTION_NAME.test(name) || !Array.isArray(parsed.collections[name])) {
      throw new Error(`INVALID_COLLECTION:${name}`);
    }
  }
} catch (err) {
  console.error(`[5k-verde] restore failed to read backup: ${err?.message || err}`);
  process.exit(1);
}

const names = Object.keys(parsed.collections);
const total = names.reduce((sum, n) => sum + parsed.collections[n].length, 0);
console.log(`[5k-verde] backup exportedAt=${parsed.exportedAt || '?'} database=${parsed.database || '?'} collections=${names.length} docs=${total}`);

if (!dryRun && !confirmed) {
  console.error('Refusing to restore without --yes (this deletes existing data in those collections). Use --dry-run to preview.');
  process.exit(2);
}

try {
  await connectFiveKDatabase(uri, { ...process.env, FIVEK_VERDE_MONGO_DB: dbName }, { dbName, serverSelectionTimeoutMS: 15000 });
  const db = getFiveKDb();
  if (!db) throw new Error('DB_NOT_READY');
  for (const name of names) {
    const docs = parsed.collections[name];
    const existing = await db.collection(name).countDocuments();
    if (dryRun) {
      console.log(`  [dry-run] ${name}: replace ${existing} with ${docs.length} docs`);
      continue;
    }
    await db.collection(name).deleteMany({});
    if (docs.length) await db.collection(name).insertMany(docs, { ordered: false });
    console.log(`  ${name}: restored ${docs.length} docs`);
  }
  if (!dryRun) {
    // Verify each collection holds exactly the number of documents in the file.
    for (const name of names) {
      const expected = parsed.collections[name].length;
      const actual = await db.collection(name).countDocuments();
      if (actual !== expected) throw new Error(`RESTORE_COUNT_MISMATCH:${name}:${actual}/${expected}`);
    }
    console.log('[5k-verde] restore verified: document counts match the backup');
  }
  console.log(`[5k-verde] restore ${dryRun ? 'dry-run ' : ''}done database=${dbName}`);
} catch (err) {
  console.error(`[5k-verde] restore failed: ${err?.message || err}`);
  process.exitCode = 1;
} finally {
  try { await disconnectFiveKDatabase(); } catch {}
}
