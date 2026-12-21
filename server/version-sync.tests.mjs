import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

function compareVersions(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x - y;
  }
  return 0;
}

test('web and Android APK versions stay in sync and the minimum client is not ahead of them', () => {
  const mainJs = read('web/js/main.js');
  const gradle = read('android/app/build.gradle');
  const serverVersion = read('server/app-version.mjs');
  const webVersion = (mainJs.match(/export const WEB_VERSION = '([^']+)'/) || [])[1];
  const gradleVersion = (gradle.match(/versionName\s+"([^"]+)"/) || [])[1];
  const serverMin = (serverVersion.match(/MIN_CLIENT_VERSION = '([^']+)'/) || [])[1];
  assert.ok(webVersion, 'WEB_VERSION missing in web/js/main.js');
  assert.ok(serverMin, 'MIN_CLIENT_VERSION missing in server/app-version.mjs');
  assert.equal(gradleVersion, webVersion, 'Android versionName must match WEB_VERSION');
  assert.ok(compareVersions(serverMin, webVersion) <= 0, 'minimum client version must not be ahead of WEB_VERSION');
});
