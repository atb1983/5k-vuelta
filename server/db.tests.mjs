import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { DEFAULT_FIVEK_VERDE_DB_NAME, getFiveKDbName, getFiveKConnection } from './db.mjs';
import { FiveKVerdeUser } from './models/FiveKVerdeUser.mjs';

test('5K database defaults to 5k-verde in production and 5k-verde-dev elsewhere', () => {
  assert.equal(DEFAULT_FIVEK_VERDE_DB_NAME, '5k-verde');
  assert.equal(getFiveKDbName({}), '5k-verde-dev');
  assert.equal(getFiveKDbName({ NODE_ENV: 'development' }), '5k-verde-dev');
  assert.equal(getFiveKDbName({ NODE_ENV: 'production' }), '5k-verde');
  assert.equal(getFiveKDbName({ NODE_ENV: 'production', FIVEK_VERDE_MONGO_DB: '  custom_5k  ' }), 'custom_5k');
});

test('5K models use the dedicated 5K connection, not the Trip Dialed connection', () => {
  assert.notEqual(FiveKVerdeUser.db, mongoose.connection);
  assert.equal(FiveKVerdeUser.db, getFiveKConnection());
});
