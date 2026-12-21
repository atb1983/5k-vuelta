import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('web, Android APK, and server minimum client versions stay in sync', () => {
  const mainJs = read('web/js/main.js');
  const gradle = read('android/app/build.gradle');
  const render = read('render.yaml');
  const envExample = read('.env.example');
  const serverVersion = read('server/app-version.mjs');
  const webVersion = (mainJs.match(/export const WEB_VERSION = '([^']+)'/) || [])[1];
  const gradleVersion = (gradle.match(/versionName\s+"([^"]+)"/) || [])[1];
  const serverMin = (serverVersion.match(/MIN_CLIENT_VERSION = '([^']+)'/) || [])[1];
  const renderMin = (render.match(/FIVEK_VERDE_MIN_CLIENT_VERSION\s*\n\s*value:\s*"([^"]+)"/) || [])[1];
  const envMin = (envExample.match(/FIVEK_VERDE_MIN_CLIENT_VERSION=(.+)/) || [])[1]?.trim();
  assert.ok(webVersion, 'WEB_VERSION missing in web/js/main.js');
  assert.equal(gradleVersion, webVersion, 'Android versionName must match WEB_VERSION');
  assert.equal(serverMin, webVersion, 'server/app-version.mjs minimum client version must match the current version');
  assert.equal(renderMin, webVersion, 'render.yaml minimum client version must match the current version');
  assert.equal(envMin, webVersion, '.env.example minimum client version must match the current version');
});
