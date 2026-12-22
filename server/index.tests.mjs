import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createFiveKVerdeApiRouter } from './index.mjs';

async function withServer(run, env = { NODE_ENV: 'test' }) {
  const app = express();
  app.use(express.json());
  app.use('/api/5k-verde', createFiveKVerdeApiRouter({ env }));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    await run(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('5K La Vuelta Verde router validates bad payloads without DB', async () => {
  await withServer(async (base) => {
    const health = await fetch(`${base}/api/5k-verde/health`);
    assert.equal(health.status, 200);
    const healthBody = await health.json();
    assert.equal(healthBody.ok, true);
    assert.equal(healthBody.service, '5k-verde');
    assert.equal(typeof healthBody.db, 'string');
    assert.equal(healthBody.secret, undefined);
    const reg = await fetch(`${base}/api/5k-verde/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(reg.status, 400);

    const login = await fetch(`${base}/api/5k-verde/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(login.status, 400);

    const vol = await fetch(`${base}/api/5k-verde/volunteer`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(vol.status, 400);

    const sync = await fetch(`${base}/api/5k-verde/field/events/sync`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(sync.status, 401); // missing field auth

    const me = await fetch(`${base}/api/5k-verde/me`);
    assert.equal(me.status, 401);

    const wallet = await fetch(`${base}/api/5k-verde/me/wallet`);
    assert.equal(wallet.status, 401);

    const applePass = await fetch(`${base}/api/5k-verde/me/wallet/apple.pkpass`);
    assert.equal(applePass.status, 401);

    const audit = await fetch(`${base}/api/5k-verde/admin/audit-logs`);
    assert.equal(audit.status, 401);

    const deleteEvent = await fetch(`${base}/api/5k-verde/admin/events/1`, { method: 'DELETE' });
    assert.equal(deleteEvent.status, 401);

    const deleteSimUsers = await fetch(`${base}/api/5k-verde/admin/simulated-users`, { method: 'DELETE' });
    assert.equal(deleteSimUsers.status, 401);

    const deleteNews = await fetch(`${base}/api/5k-verde/admin/news/1`, { method: 'DELETE' });
    assert.equal(deleteNews.status, 401);

    const deleteVolunteer = await fetch(`${base}/api/5k-verde/admin/volunteers/1`, { method: 'DELETE' });
    assert.equal(deleteVolunteer.status, 401);

    const deleteRoster = await fetch(`${base}/api/5k-verde/admin/volunteer-roster/1`, { method: 'DELETE' });
    assert.equal(deleteRoster.status, 401);

    const notifyResults = await fetch(`${base}/api/5k-verde/admin/events/notify-results`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(notifyResults.status, 401);

    const status = await fetch(`${base}/api/5k-verde/admin/status`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(status.status, 401);

    const generateReport = await fetch(`${base}/api/5k-verde/admin/news/generate-report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(generateReport.status, 401);

    const createNews = await fetch(`${base}/api/5k-verde/admin/news`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(createNews.status, 401);

    const backup = await fetch(`${base}/api/5k-verde/admin/backup`);
    assert.equal(backup.status, 401);

    const news = await fetch(`${base}/api/5k-verde/news`);
    assert.notEqual(news.status, 404);
  });
});

test('client version gate blocks old and unversioned Android WebView clients but allows the previous patch', async () => {
  await withServer(async (base) => {
    const webViewUA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';
    const noVersion = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA } });
    assert.equal(noVersion.status, 426);
    const oldApp = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA, 'x-app-version': '1.1' } });
    assert.equal(oldApp.status, 426);
    const belowMinimum = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA, 'x-app-version': '1.3.5' } });
    assert.equal(belowMinimum.status, 426);
    const previousPatch = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA, 'x-app-version': '1.3.8' } });
    assert.equal(previousPatch.status, 200);
    const currentApp = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA, 'x-app-version': '1.3.9' } });
    assert.equal(currentApp.status, 200);
    const testApp = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA, 'x-app-version': '1.3.9-test' } });
    assert.equal(testApp.status, 200);
    const browser = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': 'Mozilla/5.0 (Macintosh) Chrome/120.0.0.0 Safari/537.36' } });
    assert.equal(browser.status, 200);
  }, { NODE_ENV: 'test' });
});

test('client version gate ignores the old environment override', async () => {
  await withServer(async (base) => {
    const webViewUA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';
    const noHeader = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA } });
    assert.equal(noHeader.status, 426);
    const oldApp = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA, 'x-app-version': '1.3.5' } });
    assert.equal(oldApp.status, 426);
    const previousPatch = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA, 'x-app-version': '1.3.8' } });
    assert.equal(previousPatch.status, 200);
    const currentApp = await fetch(`${base}/api/5k-verde/health`, { headers: { 'user-agent': webViewUA, 'x-app-version': '1.3.9' } });
    assert.equal(currentApp.status, 200);
  }, { NODE_ENV: 'test', FIVEK_VERDE_MIN_CLIENT_VERSION: '1.3.1' });
});

test('5K config exposes a visible dev Turnstile test site key when only the secret is set', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/5k-verde/config`);
    const body = await res.json();
    assert.equal(body.config.turnstileSiteKey, '1x00000000000000000000AA');
  }, { NODE_ENV: 'development', TURNSTILE_SECRET_KEY: 'secret-only' });
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/5k-verde/config`);
    const body = await res.json();
    assert.equal(body.config.turnstileSiteKey, '1x00000000000000000000AA');
  }, { NODE_ENV: 'development', TURNSTILE_SITE_KEY: 'production-site-key', TURNSTILE_SECRET_KEY: 'production-secret' });
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/5k-verde/config`);
    const body = await res.json();
    assert.equal(body.config.turnstileSiteKey, null);
  }, { NODE_ENV: 'production' });
});
