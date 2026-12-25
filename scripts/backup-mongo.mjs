#!/usr/bin/env node
/**
 * Full backup of the 5K La Vuelta Verde database (all app collections, including
 * password hashes so a restore is complete). Output is EJSON (keeps Date/ObjectId
 * types) compressed with gzip.
 *
 * Usage:
 *   node scripts/backup-mongo.mjs [--out backups] [--db 5k-verde] [--uri "$MONGO_URI"] [--keep-days 30]
 *
 * --keep-days removes older local backups in the output folder (default 30;
 * 0 disables pruning). Each backup is a full independent file, not incremental.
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
  'fivek_verde_integration_keys',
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
const keepDays = Number.parseInt(arg('keep-days', process.env.FIVEK_VERDE_BACKUP_KEEP_DAYS || '30'), 10);

// Prune old full backup files in the output folder. Only files that match the
// backup name pattern are removed, never the file just written.
function pruneOldLocalBackups(dir, keep, currentFile) {
  if (!Number.isFinite(keep) || keep <= 0) return 0;
  const cutoff = Date.now() - keep * 24 * 60 * 60 * 1000;
  let removed = 0;
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return 0; }
  for (const name of names) {
    if (!/^5k-verde-backup-.*\.json\.gz$/.test(name)) continue;
    const full = path.resolve(dir, name);
    if (full === currentFile) continue;
    try {
      if (fs.statSync(full).mtimeMs < cutoff) { fs.unlinkSync(full); removed += 1; }
    } catch { /* ignore */ }
  }
  return removed;
}
const uri = String(arg('uri', process.env.FIVEK_VERDE_MONGO_URI || process.env.FIVEK_VERDE_MONGODB_URI || process.env.MONGO_URI || process.env.MONGODB_URI || '')).trim();
function dbNameFromUri(value) {
  try { return decodeURIComponent(new URL(value).pathname.replace(/^\/+/, '').split('/')[0] || ''); } catch { return ''; }
}
const dbName = String(arg('db', process.env.FIVEK_VERDE_MONGO_DB || dbNameFromUri(uri) || '5k-verde')).trim() || '5k-verde';

if (!uri) {
  console.error('Missing MongoDB URI. Set MONGO_URI / FIVEK_VERDE_MONGODB_URI or pass --uri.');
  process.exit(2);
}

// Read-only diagnostics for EMPTY_BACKUP: list app databases with data on this cluster.
async function describeEmptyWhy(db, target) {
  try {
    const existing = await db.listCollections().toArray();
    if (!existing.length) {
      const info = await db.admin().listDatabases();
      const others = [];
      for (const d of (info.databases || [])) {
        if (['admin', 'local', 'config', target].includes(d.name)) continue;
        const other = db.client.db(d.name);
        const cols = (await other.listCollections().toArray()).map((c) => c.name).filter((n) => /^fivek_verde_/.test(n));
        if (!cols.length) continue;
        const otherCounts = {};
        for (const n of cols) otherCounts[n] = await other.collection(n).estimatedDocumentCount();
        const total = Object.values(otherCounts).reduce((a, b) => a + b, 0);
        if (total > 0) {
          others.push(`${d.name} (${Object.entries(otherCounts).filter(([, c]) => c > 0).map(([n, c]) => `${n.replace(/^fivek_verde_/, '')}=${c}`).join(', ')})`);
        }
      }
      if (others.length) return `Database ${target} has no collections. Other databases on this cluster have 5k-verde data: ${others.join('; ')}. Set FIVEK_VERDE_MONGO_DB (or repository variable) to the production database.`;
      return `Database ${target} has no collections and no other database on this cluster has 5k-verde data. Check that MONGO_URI points to the production Atlas cluster.`;
    }
    return `Collections exist in ${target} but are empty.`;
  } catch (err) {
    return `Could not inspect other databases (${err?.message || err}).`;
  }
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
    const hint = await describeEmptyWhy(db, dbName);
    throw new Error(`EMPTY_BACKUP: no documents found in database ${dbName}. ${hint} Check --db or pass --allow-empty.`);
  }
  const text = EJSON.stringify(out, undefined, 0, { relaxed: false });
  const gz = zlib.gzipSync(Buffer.from(text, 'utf8'), { level: 9 });
  fs.mkdirSync(path.dirname(outFile), { recursive: true, mode: 0o700 });
  fs.writeFileSync(outFile, gz, { mode: 0o600 });
  try { fs.chmodSync(outFile, 0o600); } catch {}
  console.log(`[5k-verde] backup database=${dbName} docs=${totalDocs} size=${gz.length}B file=${outFile}`);
  for (const [name, count] of Object.entries(counts)) console.log(`  ${name}: ${count}`);
  const pruned = pruneOldLocalBackups(path.dirname(outFile), keepDays, outFile);
  if (pruned > 0) console.log(`[5k-verde] removed ${pruned} local backup file(s) older than ${keepDays} days`);
} catch (err) {
  console.error(`[5k-verde] backup failed: ${err?.message || err}`);
  process.exitCode = 1;
} finally {
  try { await disconnectFiveKDatabase(); } catch {}
}
