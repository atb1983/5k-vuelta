import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { createCompression } from './compress.mjs';

async function withServer(run) {
  const app = express();
  app.use(createCompression());
  app.get('/big', (_req, res) => {
    res.type('text/plain').send('hola '.repeat(1000));
  });
  app.get('/json', (_req, res) => res.json({ ok: true, data: 'x'.repeat(2000) }));
  app.get('/plain', (_req, res) => {
    res.set('Content-Type', 'image/png').send(Buffer.from([1, 2, 3, 4]));
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('compresses text and JSON responses and round-trips them', async () => {
  await withServer(async (base) => {
    const textRes = await fetch(`${base}/big`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(textRes.headers.get('content-encoding'), 'gzip');
    const body = await textRes.text();
    assert.equal(body, 'hola '.repeat(1000));

    const jsonRes = await fetch(`${base}/json`, { headers: { 'accept-encoding': 'br' } });
    assert.equal(jsonRes.headers.get('content-encoding'), 'br');
    const json = await jsonRes.json();
    assert.equal(json.ok, true);
  });
});

test('does not compress non-text responses or requests without accept-encoding', async () => {
  await withServer(async (base) => {
    const png = await fetch(`${base}/plain`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(png.headers.get('content-encoding'), null);
    assert.deepEqual([...new Uint8Array(await png.arrayBuffer())], [1, 2, 3, 4]);

    const plain = await new Promise((resolve, reject) => {
      http.get(`${base}/big`, (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { data += c; });
        res.on('end', () => resolve({ encoding: res.headers['content-encoding'] ?? null, data }));
      }).on('error', reject);
    });
    assert.equal(plain.encoding, null);
    assert.equal(plain.data, 'hola '.repeat(1000));
  });
});
