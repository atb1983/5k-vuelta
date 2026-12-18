#!/usr/bin/env node
/**
 * One-time backfill: set courseSlug on 5K Verde events missing it.
 * Usage:
 *   node 5k-verde/scripts/backfill-course-slug.mjs --mongo "$MONGODB_URI" --slug ciudad-real-playa-park [--dry-run]
 */
import { connectFiveKDatabase, getFiveKDb, getFiveKDbName, disconnectFiveKDatabase } from '../server/db.mjs';

function arg(name, fallback = '') {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  return process.argv[i + 1] ?? fallback;
}
const mongo = arg('mongo', process.env.MONGODB_URI || process.env.MONGO_URL || '');
const slug = arg('slug', 'ciudad-real-playa-park');
const dryRun = process.argv.includes('--dry-run');

if (!mongo) {
  console.error('Missing --mongo or MONGODB_URI');
  process.exit(2);
}

await connectFiveKDatabase(mongo, process.env);
const db = getFiveKDb();
if (!db) {
  console.error('[5k-verde] database connection is not ready');
  process.exit(2);
}
console.log(`[5k-verde] database: ${getFiveKDbName(process.env)}`);
const coll = db.collection('fivek_verde_events');
const filter = { $or: [{ courseSlug: { $exists: false } }, { courseSlug: null }, { courseSlug: '' }] };
const count = await coll.countDocuments(filter);
console.log(`[5k-verde] events missing courseSlug: ${count}`);
if (!dryRun && count > 0) {
  const res = await coll.updateMany(filter, { $set: { courseSlug: slug } });
  console.log(`[5k-verde] updated: ${res.modifiedCount}`);
} else {
  console.log('[5k-verde] dry-run/noop');
}
await disconnectFiveKDatabase();
