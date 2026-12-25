import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const webRoot = path.resolve(process.cwd(), 'web');
const swSource = fs.readFileSync(path.join(webRoot, 'sw.js'), 'utf8');

test('service worker declares a cache name', () => {
  assert.match(swSource, /const CACHE = '5k-verde-shell-v\d+';/);
});

test('every SHELL entry points to an existing file or known route', () => {
  const shellMatch = swSource.match(/const SHELL = \[([\s\S]*?)\];/);
  assert.ok(shellMatch, 'SHELL array not found');
  const entries = [...shellMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(entries.length > 0, 'SHELL is empty');

  const routeToFile = {
    '/': 'index.html',
    '/course': 'course.html',
    '/results': 'events.html',
    '/results/': 'events.html',
    '/challenges': 'challenges.html',
    '/qr': 'qr.html',
    '/admin': 'admin.html',
    '/instalar': 'app.html',
    '/offline': 'offline.html',
  };

  const seen = new Set();
  for (const entry of entries) {
    assert.ok(!seen.has(entry), `duplicate SHELL entry: ${entry}`);
    seen.add(entry);

    let relative = entry;
    if (routeToFile[relative]) relative = '/' + routeToFile[relative];
    if (relative.endsWith('/')) relative += 'index.html';
    relative = relative.replace(/^\//, '');

    const filePath = path.join(webRoot, relative);
    assert.ok(fs.existsSync(filePath), `missing cached file for ${entry} (${filePath})`);
  }
});
