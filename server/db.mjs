import mongoose from 'mongoose';

export const DEFAULT_FIVEK_VERDE_DB_NAME = '5k-verde';

let fiveKConnection = null;

export function getFiveKDbName(env = process.env) {
  const configured = String(env?.FIVEK_VERDE_MONGO_DB || '').trim();
  if (configured) return configured;
  // Local/dev must not touch production data: use 5k-verde-dev unless prod.
  const isProd = String(env?.NODE_ENV || '').trim().toLowerCase() === 'production';
  return isProd ? DEFAULT_FIVEK_VERDE_DB_NAME : `${DEFAULT_FIVEK_VERDE_DB_NAME}-dev`;
}

export function getFiveKConnection() {
  if (!fiveKConnection) {
    fiveKConnection = mongoose.createConnection();
    // Avoid an unhandled 'error' event if the dedicated 5K database is down.
    fiveKConnection.on('error', () => {});
  }
  return fiveKConnection;
}

export async function connectFiveKDatabase(uri, env = process.env, options = {}) {
  if (!uri) throw new Error('FIVEK_VERDE_MONGO_URI_MISSING');
  const conn = getFiveKConnection();
  if (conn.readyState === 1) return conn;
  if (conn.readyState === 2) {
    await conn.asPromise();
    return conn;
  }
  const dbName = options.dbName || getFiveKDbName(env);
  await conn.openUri(uri, { ...options, dbName });
  return conn;
}

export function getFiveKDb() {
  const conn = getFiveKConnection();
  return conn.readyState === 1 ? conn.db : null;
}

export function getFiveKReadyState() {
  return getFiveKConnection().readyState;
}

export async function disconnectFiveKDatabase() {
  if (!fiveKConnection || fiveKConnection.readyState === 0) return;
  await fiveKConnection.close();
}
