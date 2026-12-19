#!/usr/bin/env node
/**
 * Full backup of the 5K La Vuelta Verde database (all app collections, including
 * password hashes so a restore is complete). Output is EJSON (keeps Date/ObjectId
 * types) compressed with gzip.
 *
 * Usage:
 *   node scripts/backup-mongo.mjs [--out backups] [--db 5k-verde] [--uri "$MONGO_URI"]
 *
 * URI falls back to FIVEK_VERDE_MONGO_URI, FIVEK_VERDE_MONGODB_URI, MONGO_URI,
 * MONGODB_URI, then .env. Never commit backup files or share them: they contain
 * personal data and credentials hashes.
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

// Ephemeral rate-limit keys are excluded on purpose.
export const BACKUP_COLLECTIONS = [
  'fivek_verde_users',
  'fivek_verde_events',
  'fivek_verde_event_statuses',
  'fivek_verde_news_posts',
  'fivek_verde_site_status',
  'fivek_verde_volunteers',
  'fivek_verde_volunteer_roster',
  'fivek_verde_volunteer_requests',
  'fivek_verde_attendance_intents',
  'fivek_verde_audit_logs',
];

function arg(name, fallback = '') {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  return process.argv[i + 1] ?? fallback;
}

const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
const allowEmpty = process.argv.includes('--allow-empty');
const outDir = path.resolve(arg('out', 'backups'));
const outFile = path.resolve(arg('file', path.join(outDir, `5k-verde-backup-${stamp}.json.gz`)));
const dbName = String(arg('db', process.env.FIVEK_VERDE_MONGO_DB || '5k-verde')).trim() || '5k-verde';
const uri = String(arg('uri', process.env.FIVEK_VERDE_MONGO_URI || process.env.FIVEK_VERDE_MONGODB_URI || process.env.MONGO_URI || process.env.MONGODB_URI || '')).trim();

if (!uri) {
  console.error('Missing MongoDB URI. Set MONGO_URI / FIVEK_VERDE_MONGODB_URI or pass --uri.');
  process.exit(2);
}

try {
  await connectFiveKDatabase(uri, { ...process.env, FIVEK_VERDE_MONGO_DB: dbName }, { dbName, serverSelectionTimeoutMS: 15000 });
  const db = getFiveKDb();
  if (!db) throw new Error('DB_NOT_READY');
  const out = {
    app: '5k-la-vuelta-verde',
    format: 'ejson',
    exportedAt: new Date().toISOString(),
    database: dbName,
    collections: {},
  };
  const counts = {};
  for (const name of BACKUP_COLLECTIONS) {
    const docs = await db.collection(name).find({}).toArray();
    out.collections[name] = docs;
    counts[name] = docs.length;
  }
  const totalDocs = Object.values(counts).reduce((a, b) => a + b, 0);
  if (totalDocs === 0 && !allowEmpty) {
    throw new Error(`EMPTY_BACKUP: no documents found in database ${dbName}. Check --db or pass --allow-empty.`);
  }
  const text = EJSON.stringify(out, undefined, 0, { relaxed: false });
  const gz = zlib.gzipSync(Buffer.from(text, 'utf8'), { level: 9 });
  fs.mkdirSync(path.dirname(outFile), { recursive: true, mode: 0o700 });
  fs.writeFileSync(outFile, gz, { mode: 0o600 });
  try { fs.chmodSync(outFile, 0o600); } catch {}
  console.log(`[5k-verde] backup database=${dbName} docs=${totalDocs} size=${gz.length}B file=${outFile}`);
  for (const [name, count] of Object.entries(counts)) console.log(`  ${name}: ${count}`);
} catch (err) {
  console.error(`[5k-verde] backup failed: ${err?.message || err}`);
  process.exitCode = 1;
} finally {
  try { await disconnectFiveKDatabase(); } catch {}
}
