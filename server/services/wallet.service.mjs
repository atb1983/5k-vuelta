import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFile } from 'node:child_process';

const APPLE_PASS_FORMAT = 'PKBarcodeFormatQR';
const PASS_COLOR = '#1f7a45';
const RUNNER_CODE_PREFIX = '5KVERDE:';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function normalizePem(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.includes('BEGIN ')) return raw.replace(/\\n/g, '\n');
  try {
    const decoded = Buffer.from(raw, 'base64').toString('utf8');
    return decoded.includes('BEGIN ') ? decoded : '';
  } catch {
    return '';
  }
}

async function loadPem(env, key) {
  const filePath = String(env[`${key}_PATH`] || '').trim();
  if (filePath) return fs.readFile(filePath, 'utf8');
  return normalizePem(env[key]);
}

function validBaseUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.origin;
  } catch {
    return '';
  }
}

export function walletBaseUrl(req, env = {}) {
  const configured = validBaseUrl(env.APP_BASE_URL);
  if (configured) return configured;
  const host = String(req?.headers?.host || '').trim();
  if (!host) return '';
  return validBaseUrl(`${req?.protocol || 'http'}://${host}`);
}

export function walletAvailability(env = {}) {
  const apple = Boolean(
    String(env.FIVEK_VERDE_APPLE_PASS_TYPE_ID || '').trim() &&
    String(env.FIVEK_VERDE_APPLE_TEAM_ID || '').trim() &&
    (String(env.FIVEK_VERDE_APPLE_PASS_CERT || '').trim() || String(env.FIVEK_VERDE_APPLE_PASS_CERT_PATH || '').trim()) &&
    (String(env.FIVEK_VERDE_APPLE_PASS_KEY || '').trim() || String(env.FIVEK_VERDE_APPLE_PASS_KEY_PATH || '').trim()) &&
    (String(env.FIVEK_VERDE_APPLE_WWDR_CERT || '').trim() || String(env.FIVEK_VERDE_APPLE_WWDR_CERT_PATH || '').trim())
  );
  const google = Boolean(
    String(env.FIVEK_VERDE_GOOGLE_WALLET_ISSUER_ID || '').trim() &&
    String(env.FIVEK_VERDE_GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL || '').trim() &&
    normalizePem(env.FIVEK_VERDE_GOOGLE_WALLET_PRIVATE_KEY)
  );
  return { apple, google };
}

function sanitizeRunnerId(runnerId) {
  return String(runnerId || '').trim().replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase();
}

export function buildApplePassJson({ runnerId, env = {} }) {
  const passTypeIdentifier = String(env.FIVEK_VERDE_APPLE_PASS_TYPE_ID || '').trim();
  const teamIdentifier = String(env.FIVEK_VERDE_APPLE_TEAM_ID || '').trim();
  if (!passTypeIdentifier || !teamIdentifier) throw new Error('WALLET_APPLE_NOT_CONFIGURED');
  const code = `${RUNNER_CODE_PREFIX}${runnerId}`;
  return {
    formatVersion: 1,
    passTypeIdentifier,
    teamIdentifier,
    serialNumber: `5kverde-${sanitizeRunnerId(runnerId)}`,
    organizationName: '5K La Vuelta Verde',
    description: `Código QR de corredor 5K La Vuelta Verde (${runnerId})`,
    foregroundColor: 'rgb(255,255,255)',
    backgroundColor: 'rgb(31,122,69)',
    labelColor: 'rgb(255,255,255)',
    generic: {
      headerFields: [{ key: 'runner', label: 'CORREDOR', value: String(runnerId) }],
      primaryFields: [{ key: 'event', label: 'EVENTO', value: '5K La Vuelta Verde' }],
      secondaryFields: [{ key: 'when', label: 'CUÁNDO', value: 'Sábados a las 9:00' }],
      auxiliaryFields: [],
      backFields: [
        { key: 'instructions', label: 'Instrucciones', value: 'Muestra este QR al llegar a meta. También puedes dictar tu ID de corredor.' },
        { key: 'safety', label: 'Aviso', value: 'El recorrido es por caminos de tierra. Pueden circular coches: ten cuidado. Puedes venir con tu perro.' },
      ],
    },
    barcodes: [{ format: APPLE_PASS_FORMAT, message: code, messageEncoding: 'iso-8859-1', altText: String(runnerId) }],
    barcode: { format: APPLE_PASS_FORMAT, message: code, messageEncoding: 'iso-8859-1', altText: String(runnerId) },
  };
}

export function buildGoogleWalletSaveUrl({ runnerId, env = {}, baseUrl = '', now = Date.now() }) {
  const issuerId = String(env.FIVEK_VERDE_GOOGLE_WALLET_ISSUER_ID || '').trim();
  const serviceAccountEmail = String(env.FIVEK_VERDE_GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL || '').trim();
  const privateKey = normalizePem(env.FIVEK_VERDE_GOOGLE_WALLET_PRIVATE_KEY);
  const base = validBaseUrl(baseUrl || env.APP_BASE_URL);
  if (!issuerId || !serviceAccountEmail || !privateKey || !base) return null;
  const rawClassId = String(env.FIVEK_VERDE_GOOGLE_WALLET_CLASS_ID || '5kverde_runner').trim() || '5kverde_runner';
  // Google Wallet requires every class ID to start with the issuer ID. Accept both
  // a short suffix ("qr_code") and a full class ID ("<issuerId>.qr_code").
  const classId = rawClassId.startsWith(`${issuerId}.`) ? rawClassId : `${issuerId}.${rawClassId.replace(/^\.+/, '')}`;
  const id = `${issuerId}.5kverde_${sanitizeRunnerId(runnerId)}`;
  const code = `${RUNNER_CODE_PREFIX}${runnerId}`;
  const isPublicHttps = base.startsWith('https://');
  const genericObject = {
    id,
    classId,
    state: 'ACTIVE',
    hexBackgroundColor: PASS_COLOR,
    cardTitle: { defaultValue: { language: 'es', value: '5K La Vuelta Verde' } },
    header: { defaultValue: { language: 'es', value: '5K La Vuelta Verde' } },
    subheader: { defaultValue: { language: 'es', value: `Corredor ${runnerId}` } },
    barcode: { type: 'QR_CODE', value: code, alternateText: code },
    textModulesData: [{
      id: 'instructions',
      header: 'Instrucciones',
      body: 'Muestra este QR al llegar a meta. Sábados a las 9:00. Caminos de tierra: cuidado con coches. Puedes venir con tu perro.',
    }],
  };
  // Google servers must be able to fetch the logo over HTTPS. Skip it in local dev.
  if (isPublicHttps) {
    genericObject.logo = {
      sourceUri: { uri: `${base}/img/icon-192.png` },
      contentDescription: { defaultValue: { language: 'es', value: '5K La Vuelta Verde' } },
    };
  }
  const claims = {
    iss: serviceAccountEmail,
    aud: 'google',
    typ: 'savetowallet',
    iat: Math.floor(now / 1000),
    ...(isPublicHttps ? { origins: [base] } : {}),
    payload: {
      // Include the class so Google creates it on first save if it does not exist yet.
      genericClasses: [{ id: classId }],
      genericObjects: [genericObject],
    },
  };
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${body}`), privateKey).toString('base64url');
  return `https://pay.google.com/gp/v/save/${header}.${body}.${signature}`;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function solidPng(width, height) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = 31;
    row[2 + x * 3] = 122;
    row[3 + x * 3] = 69;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

export function createStoredZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const dataBuf = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data);
    const crc = crc32(dataBuf);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    localParts.push(local, nameBuf, dataBuf);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + dataBuf.length;
  }
  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralBuf, eocd]);
}

async function signAppleManifest(manifestBuffer, env) {
  const certPem = await loadPem(env, 'FIVEK_VERDE_APPLE_PASS_CERT');
  const keyPem = await loadPem(env, 'FIVEK_VERDE_APPLE_PASS_KEY');
  const wwdrPem = await loadPem(env, 'FIVEK_VERDE_APPLE_WWDR_CERT');
  if (!certPem.includes('BEGIN CERTIFICATE') || !keyPem.includes('BEGIN ') || !wwdrPem.includes('BEGIN CERTIFICATE')) {
    throw new Error('WALLET_APPLE_CERT_INVALID');
  }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '5k-verde-pass-'));
  try {
    await fs.chmod(dir, 0o700);
    const certPath = path.join(dir, 'cert.pem');
    const keyPath = path.join(dir, 'key.pem');
    const wwdrPath = path.join(dir, 'wwdr.pem');
    const manifestPath = path.join(dir, 'manifest.json');
    const signaturePath = path.join(dir, 'signature');
    await Promise.all([
      fs.writeFile(certPath, certPem, { mode: 0o600 }),
      fs.writeFile(keyPath, keyPem, { mode: 0o600 }),
      fs.writeFile(wwdrPath, wwdrPem, { mode: 0o600 }),
      fs.writeFile(manifestPath, manifestBuffer, { mode: 0o600 }),
    ]);
    const args = ['smime', '-sign', '-binary', '-outform', 'DER', '-signer', certPath, '-inkey', keyPath, '-certfile', wwdrPath];
    const childEnv = { ...process.env };
    const password = String(env.FIVEK_VERDE_APPLE_PASS_KEY_PASSWORD || '');
    if (password) {
      args.push('-passin', 'env:5KV_PASS_KEY_PASSWORD');
      childEnv['5KV_PASS_KEY_PASSWORD'] = password;
    }
    args.push('-in', manifestPath, '-out', signaturePath);
    await new Promise((resolve, reject) => {
      execFile('openssl', args, { env: childEnv, timeout: 10000 }, (err) => (err ? reject(err) : resolve()));
    });
    return await fs.readFile(signaturePath);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export async function createApplePass({ runnerId, env = {}, signManifest } = {}) {
  const availability = walletAvailability(env);
  if (!availability.apple) throw new Error('WALLET_APPLE_NOT_CONFIGURED');
  const passJson = buildApplePassJson({ runnerId, env });
  const passBuffer = Buffer.from(JSON.stringify(passJson), 'utf8');
  const files = [
    { name: 'icon.png', data: solidPng(29, 29) },
    { name: 'icon@2x.png', data: solidPng(58, 58) },
    { name: 'pass.json', data: passBuffer },
  ];
  const manifest = {};
  for (const file of files) manifest[file.name] = crypto.createHash('sha1').update(file.data).digest('hex');
  const manifestBuffer = Buffer.from(JSON.stringify(manifest), 'utf8');
  const signature = signManifest
    ? await signManifest(manifestBuffer, env)
    : await signAppleManifest(manifestBuffer, env);
  files.push({ name: 'manifest.json', data: manifestBuffer }, { name: 'signature', data: signature });
  return createStoredZip(files);
}
