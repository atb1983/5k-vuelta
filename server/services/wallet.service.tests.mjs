import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  walletAvailability,
  buildApplePassJson,
  buildGoogleWalletSaveUrl,
  createApplePass,
  walletBaseUrl,
} from './wallet.service.mjs';

function readStoredZip(buf) {
  const files = {};
  let offset = 0;
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const size = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const start = offset + 30 + nameLen + extraLen;
    files[name] = buf.subarray(start, start + size);
    offset = start + size;
  }
  return files;
}

test('walletAvailability requires complete Apple and Google config', () => {
  assert.deepEqual(walletAvailability({}), { apple: false, google: false });
  const google = walletAvailability({
    FIVEK_VERDE_GOOGLE_WALLET_ISSUER_ID: '123',
    FIVEK_VERDE_GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL: 'svc@example.com',
    FIVEK_VERDE_GOOGLE_WALLET_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----',
  });
  assert.equal(google.google, true);
  assert.equal(google.apple, false);
});

test('walletBaseUrl prefers APP_BASE_URL and rejects non-web origins', () => {
  assert.equal(walletBaseUrl({ headers: { host: 'localhost:3000' } }, { APP_BASE_URL: 'https://tripdialed.app' }), 'https://tripdialed.app');
  assert.equal(walletBaseUrl({ protocol: 'http', headers: { host: 'localhost:3000' } }, {}), 'http://localhost:3000');
  assert.equal(walletBaseUrl({ protocol: 'http', headers: { host: 'localhost:3000' } }, { APP_BASE_URL: 'javascript:alert(1)' }), 'http://localhost:3000');
});

test('buildApplePassJson builds a generic pass with QR runner code', () => {
  const pass = buildApplePassJson({
    runnerId: 'Ana-5K',
    env: { FIVEK_VERDE_APPLE_PASS_TYPE_ID: 'pass.com.example.5kverde', FIVEK_VERDE_APPLE_TEAM_ID: 'TEAM123' },
  });
  assert.equal(pass.formatVersion, 1);
  assert.equal(pass.passTypeIdentifier, 'pass.com.example.5kverde');
  assert.equal(pass.teamIdentifier, 'TEAM123');
  assert.equal(pass.serialNumber, '5kverde-ana-5k');
  assert.equal(pass.barcodes[0].format, 'PKBarcodeFormatQR');
  assert.equal(pass.barcodes[0].message, '5KVERDE:Ana-5K');
  assert.equal(pass.generic.headerFields[0].value, 'Ana-5K');
  assert.equal(JSON.stringify(pass).includes('@example.com'), false);
});

test('createApplePass writes manifest, icon PNGs, and signature into a zip', async () => {
  const env = {
    FIVEK_VERDE_APPLE_PASS_TYPE_ID: 'pass.com.example.5kverde',
    FIVEK_VERDE_APPLE_TEAM_ID: 'TEAM123',
    FIVEK_VERDE_APPLE_PASS_CERT: '-----BEGIN CERTIFICATE-----x-----END CERTIFICATE-----',
    FIVEK_VERDE_APPLE_PASS_KEY: '-----BEGIN PRIVATE KEY-----x-----END PRIVATE KEY-----',
    FIVEK_VERDE_APPLE_WWDR_CERT: '-----BEGIN CERTIFICATE-----y-----END CERTIFICATE-----',
  };
  const zip = await createApplePass({ runnerId: 'runner1', env, signManifest: async () => Buffer.from('signed') });
  const files = readStoredZip(zip);
  assert.deepEqual(Object.keys(files).sort(), ['icon.png', 'icon@2x.png', 'manifest.json', 'pass.json', 'signature']);
  assert.deepEqual([...files['icon.png'].subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.deepEqual([...files['icon@2x.png'].subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(files.signature.toString(), 'signed');
  const manifest = JSON.parse(files['manifest.json'].toString());
  assert.equal(manifest['pass.json'], crypto.createHash('sha1').update(files['pass.json']).digest('hex'));
  assert.equal(manifest['icon.png'], crypto.createHash('sha1').update(files['icon.png']).digest('hex'));
  const pass = JSON.parse(files['pass.json'].toString());
  assert.equal(pass.barcodes[0].message, '5KVERDE:runner1');
});

test('buildGoogleWalletSaveUrl signs a valid JWT save link', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const env = {
    FIVEK_VERDE_GOOGLE_WALLET_ISSUER_ID: '3388000000022222222',
    FIVEK_VERDE_GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL: 'wallet@example.iam.gserviceaccount.com',
    FIVEK_VERDE_GOOGLE_WALLET_PRIVATE_KEY: pem,
  };
  const url = buildGoogleWalletSaveUrl({ runnerId: 'Runner_1', env, baseUrl: 'https://tripdialed.app', now: 1700000000000 });
  assert.ok(url.startsWith('https://pay.google.com/gp/v/save/'));
  const jwt = url.split('/').pop();
  const [header, body, signature] = jwt.split('.');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${header}.${body}`), publicKey, Buffer.from(signature, 'base64url'));
  assert.equal(ok, true);
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
  assert.equal(claims.aud, 'google');
  assert.deepEqual(claims.origins, ['https://tripdialed.app']);
  const object = claims.payload.genericObjects[0];
  assert.equal(object.barcode.type, 'QR_CODE');
  assert.equal(object.barcode.value, '5KVERDE:Runner_1');
  assert.equal(object.classId, '3388000000022222222.5kverde_runner');
  assert.equal(object.state, 'ACTIVE');
  assert.equal(claims.payload.genericClasses[0].id, '3388000000022222222.5kverde_runner');
  assert.equal(object.logo.sourceUri.uri, 'https://tripdialed.app/img/icon-192.png');
  assert.equal(JSON.stringify(claims).includes('@'), true);
  assert.equal(JSON.stringify(claims).includes('password'), false);
});

test('buildGoogleWalletSaveUrl prefixes a short class ID and omits local-only fields', () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const env = {
    FIVEK_VERDE_GOOGLE_WALLET_ISSUER_ID: '3388000000022222222',
    FIVEK_VERDE_GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL: 'wallet@example.iam.gserviceaccount.com',
    FIVEK_VERDE_GOOGLE_WALLET_PRIVATE_KEY: pem,
    FIVEK_VERDE_GOOGLE_WALLET_CLASS_ID: 'qr_code',
  };
  const url = buildGoogleWalletSaveUrl({ runnerId: 'Runner_1', env, baseUrl: 'http://localhost:3010', now: 1700000000000 });
  const claims = JSON.parse(Buffer.from(url.split('/').pop().split('.')[1], 'base64url').toString());
  const object = claims.payload.genericObjects[0];
  assert.equal(object.id, '3388000000022222222.5kverde_runner_1');
  assert.equal(object.classId, '3388000000022222222.qr_code');
  assert.equal(claims.payload.genericClasses[0].id, object.classId);
  assert.equal('logo' in object, false);
  assert.equal('origins' in claims, false);
});
