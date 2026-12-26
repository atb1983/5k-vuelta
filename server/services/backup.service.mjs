import zlib from 'node:zlib';
import { EJSON } from 'bson';

export const RESTORE_CONFIRMATION_PHRASE = 'RESTAURAR BASE DE DATOS';
const COLLECTION_NAME = /^fivek_verde_[a-z_]+$/;
const RESTORE_COLLECTIONS = new Set([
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
  'fivek_verde_message_templates',
]);
const MAX_RESTORE_BYTES = 50 * 1024 * 1024;
const MAX_RESTORE_DOCS = 500000;

function backupError(code) {
  const err = new Error(code);
  err.code = code;
  return err;
}

// Parse and validate a full backup produced by scripts/backup-mongo.mjs.
// Accepts raw JSON or gzip-compressed JSON; partial admin exports are rejected
// because they lack password hashes and would lock users out after a restore.
export function parseFiveKBackup(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw backupError('RESTORE_FILE_REQUIRED');
  let text;
  if (buffer[0] === 0x1f && buffer[1] === 0x8b) {
    try {
      text = zlib.gunzipSync(buffer, { maxOutputLength: MAX_RESTORE_BYTES }).toString('utf8');
    } catch {
      throw backupError('RESTORE_INVALID_BACKUP');
    }
  } else {
    if (buffer.length > MAX_RESTORE_BYTES) throw backupError('RESTORE_INVALID_BACKUP');
    text = buffer.toString('utf8');
  }
  let parsed;
  try {
    parsed = EJSON.parse(text, { relaxed: false });
  } catch {
    throw backupError('RESTORE_INVALID_BACKUP');
  }
  if (
    !parsed || typeof parsed !== 'object' ||
    parsed.app !== '5k-la-vuelta-verde' ||
    parsed.format !== 'ejson' ||
    !parsed.collections || typeof parsed.collections !== 'object' || Array.isArray(parsed.collections)
  ) {
    throw backupError('RESTORE_INVALID_BACKUP');
  }
  const names = Object.keys(parsed.collections);
  if (!names.length) throw backupError('RESTORE_INVALID_BACKUP');
  let total = 0;
  for (const name of names) {
    const docs = parsed.collections[name];
    if (!COLLECTION_NAME.test(name) || !RESTORE_COLLECTIONS.has(name) || !Array.isArray(docs)) throw backupError('RESTORE_INVALID_BACKUP');
    total += docs.length;
    if (total > MAX_RESTORE_DOCS) throw backupError('RESTORE_INVALID_BACKUP');
  }
  const users = parsed.collections.fivek_verde_users;
  if (Array.isArray(users)) {
    if (!users.length) throw backupError('RESTORE_INCOMPLETE_BACKUP');
    if (users.some((doc) => !doc || typeof doc !== 'object' || typeof doc.passwordHash !== 'string' || !doc.passwordHash)) {
      throw backupError('RESTORE_INCOMPLETE_BACKUP');
    }
  }
  return parsed;
}

export function summarizeFiveKBackup(parsed) {
  const collections = {};
  let totalDocs = 0;
  for (const [name, docs] of Object.entries(parsed.collections || {})) {
    collections[name] = Array.isArray(docs) ? docs.length : 0;
    totalDocs += collections[name];
  }
  return { collections, totalDocs, exportedAt: parsed.exportedAt || null };
}

export async function restoreFiveKBackup(db, parsed, { dryRun = false } = {}) {
  if (!db) throw backupError('DB_NOT_READY');
  const summary = summarizeFiveKBackup(parsed);
  const names = Object.keys(parsed.collections);
  const existing = {};
  for (const name of names) {
    existing[name] = await db.collection(name).countDocuments();
  }
  if (dryRun) {
    return { dryRun: true, ...summary, existing };
  }
  // Snapshot current data in memory so a failure mid-restore can roll back.
  const snapshots = {};
  for (const name of names) {
    const cursor = db.collection(name).find ? db.collection(name).find({}) : null;
    snapshots[name] = cursor && typeof cursor.toArray === 'function' ? await cursor.toArray() : [];
  }
  try {
    for (const name of names) {
      const docs = parsed.collections[name];
      await db.collection(name).deleteMany({});
      if (docs.length) await db.collection(name).insertMany(docs, { ordered: false });
    }
  } catch (err) {
    // Best-effort rollback to the pre-restore snapshot.
    let rollbackError = false;
    for (const name of names) {
      try {
        await db.collection(name).deleteMany({});
        if (snapshots[name].length) await db.collection(name).insertMany(snapshots[name], { ordered: false });
      } catch {
        rollbackError = true;
      }
    }
    if (rollbackError) throw backupError('RESTORE_ROLLBACK_INCOMPLETE');
    throw err;
  }
  return { dryRun: false, ...summary, existing };
}
