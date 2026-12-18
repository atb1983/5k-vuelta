#!/usr/bin/env node
/**
 * Copy 5K Verde collections from the legacy Trip Dialed database into the
 * dedicated 5k-verde database.
 *
 * Usage:
 *   node 5k-verde/scripts/migrate-to-own-db.mjs --mongo "$MONGO_URI" [--source-db trip-planner] [--target-db 5k-verde] [--dry-run]
 */
import mongoose from 'mongoose';
import { getFiveKDbName } from '../server/db.mjs';

const COLLECTIONS = [
  'fivek_verde_users',
  'fivek_verde_events',
  'fivek_verde_audit_logs',
  'fivek_verde_rate_limits',
  'fivek_verde_news_posts',
  'fivek_verde_site_status',
  'fivek_verde_event_statuses',
];

function arg(name, fallback = '') {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  return process.argv[i + 1] ?? fallback;
}

const mongo = arg('mongo', process.env.MONGODB_URI || process.env.MONGO_URI || process.env.MONGO_URI_LOCAL || '');
const dryRun = process.argv.includes('--dry-run');

if (!mongo) {
  console.error('Missing --mongo or MONGO_URI');
  process.exit(2);
}

await mongoose.connect(mongo);
const client = mongoose.connection.getClient();
const sourceDbName = arg('source-db', mongoose.connection.db.databaseName);
const targetDbName = arg('target-db', getFiveKDbName(process.env));

if (sourceDbName === targetDbName) {
  console.error(`Source and target database are the same (${sourceDbName}); refusing to copy.`);
  await mongoose.disconnect();
  process.exit(2);
}

const source = client.db(sourceDbName);
const target = client.db(targetDbName);
console.log(`[5k-verde] source database: ${sourceDbName}`);
console.log(`[5k-verde] target database: ${targetDbName}${dryRun ? ' (dry-run)' : ''}`);

let copied = 0;
for (const name of COLLECTIONS) {
  const docs = await source.collection(name).find({}).toArray();
  if (!docs.length) {
    console.log(`[5k-verde] ${name}: 0 documents`);
    continue;
  }
  if (dryRun) {
    console.log(`[5k-verde] ${name}: ${docs.length} documents (dry-run)`);
    continue;
  }
  const ops = docs.map((doc) => ({
    replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true },
  }));
  const result = await target.collection(name).bulkWrite(ops, { ordered: false });
  copied += docs.length;
  console.log(`[5k-verde] ${name}: ${docs.length} documents (upserted ${result.upsertedCount}, modified ${result.modifiedCount})`);
}

console.log(`[5k-verde] done; ${copied} document(s) copied`);
await mongoose.disconnect();
