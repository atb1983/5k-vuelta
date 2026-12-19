import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createSecurityHeaders, buildCsp } from './security-headers.mjs';

async function headersFor(env) {
  const app = express();
  app.use(createSecurityHeaders(env));
  app.get('/x', (_req, res) => res.json({ ok: true }));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/x`);
    return res.headers;
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('security headers are set with a strict CSP', async () => {
  const h = await headersFor({ NODE_ENV: 'development' });
  assert.equal(h.get('x-content-type-options'), 'nosniff');
  assert.equal(h.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(h.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(h.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
  const csp = h.get('content-security-policy');
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'self'/);
  assert.match(csp, /base-uri 'self'/);
  assert.doesNotMatch(csp, /upgrade-insecure-requests/);
  assert.equal(h.get('strict-transport-security'), null);
});

test('production adds HSTS and upgrade-insecure-requests', async () => {
  const h = await headersFor({ NODE_ENV: 'production' });
  assert.match(h.get('strict-transport-security'), /max-age=15552000/);
  assert.match(h.get('content-security-policy'), /upgrade-insecure-requests/);
  assert.match(buildCsp({ NODE_ENV: 'production' }), /upgrade-insecure-requests/);
});
