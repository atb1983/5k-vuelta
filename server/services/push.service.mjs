// Sends Android push notifications through Firebase Cloud Messaging (HTTP v1).
// Requires a Google service account with the Firebase Messaging API enabled.
// Configure FIVEK_VERDE_FCM_PROJECT_ID and either FIVEK_VERDE_FCM_SERVICE_ACCOUNT
// (base64 or raw JSON) or FIVEK_VERDE_FCM_SERVICE_ACCOUNT_EMAIL + FIVEK_VERDE_FCM_PRIVATE_KEY.
import crypto from 'node:crypto';

function serviceAccount(env = process.env) {
  const raw = String(env.FIVEK_VERDE_FCM_SERVICE_ACCOUNT || '').trim();
  if (raw) {
    let text = raw;
    if (!text.startsWith('{')) text = Buffer.from(raw, 'base64').toString('utf8');
    try {
      const json = JSON.parse(text);
      if (json?.client_email && json?.private_key) return json;
    } catch { /* fall through */ }
  }
  const email = String(env.FIVEK_VERDE_FCM_SERVICE_ACCOUNT_EMAIL || '').trim();
  const key = String(env.FIVEK_VERDE_FCM_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  if (!email || !key) return null;
  return { client_email: email, private_key: key };
}

function fcmConfig(env = process.env) {
  const account = serviceAccount(env);
  const projectId = String(env.FIVEK_VERDE_FCM_PROJECT_ID || account?.project_id || '').trim();
  if (!account || !projectId) return null;
  return { account, projectId };
}

export function pushConfigured(env = process.env) {
  return Boolean(fcmConfig(env));
}

let cachedAccess = { token: '', expiresAt: 0 };

async function getAccessToken(account, env = process.env) {
  const now = Date.now();
  if (cachedAccess.token && cachedAccess.expiresAt > now + 60_000) return cachedAccess.token;
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claim = {
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: Math.floor(now / 1000),
    exp: Math.floor(now / 1000) + 3600,
  };
  const body = Buffer.from(JSON.stringify(claim)).toString('base64url');
  const signingInput = `${header}.${body}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput), account.private_key).toString('base64url');
  const assertion = `${signingInput}.${signature}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) throw new Error(`FCM_TOKEN_FAILED_${res.status}`);
  cachedAccess = {
    token: String(data.access_token),
    expiresAt: now + (Number(data.expires_in) || 3600) * 1000,
  };
  return cachedAccess.token;
}

// Send one notification to many device tokens. Returns { sent, failed, invalidTokens }.
export async function sendPush(tokens, { title, body, data = {} } = {}, env = process.env) {
  const list = Array.from(new Set((Array.isArray(tokens) ? tokens : []).map((t) => String(t || '').trim()).filter(Boolean)));
  if (!list.length) return { sent: 0, failed: 0, invalidTokens: [], skipped: true };
  const config = fcmConfig(env);
  if (!config) return { sent: 0, failed: 0, invalidTokens: [], skipped: true };
  let accessToken;
  try {
    accessToken = await getAccessToken(config.account, env);
  } catch {
    return { sent: 0, failed: list.length, invalidTokens: [], error: 'FCM_TOKEN_FAILED' };
  }
  const safeData = Object.fromEntries(Object.entries(data || {}).map(([k, v]) => [String(k), String(v ?? '')]));
  let sent = 0;
  let failed = 0;
  const invalidTokens = [];
  const errors = [];
  for (const token of list) {
    const message = {
      message: {
        token,
        notification: { title: String(title || ''), body: String(body || '') },
        ...(Object.keys(safeData).length ? { data: safeData } : {}),
      },
    };
    try {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/messages:send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(message),
      });
      if (res.ok) { sent += 1; continue; }
      const detail = await res.json().catch(() => ({}));
      const status = String(detail?.error?.status || '');
      const code = detail?.error?.details?.find?.((d) => d?.errorCode)?.errorCode || '';
      if (res.status === 404 || status === 'NOT_FOUND' || code === 'UNREGISTERED' || code === 'INVALID_ARGUMENT') {
        invalidTokens.push(token);
      }
      errors.push([`HTTP_${res.status}`, status, code].filter(Boolean).join('/'));
      failed += 1;
    } catch {
      errors.push('NETWORK_ERROR');
      failed += 1;
    }
  }
  return { sent, failed, invalidTokens, errors };
}

// Web Push (browser) using the Firebase Web Push VAPID key pair.
export function webPushConfigured(env = process.env) {
  return Boolean(String(env.FB_WEB_PNS_PUBLIC || '').trim() && String(env.FB_WEB_PNS_PRIVATE || '').trim());
}

let webPushReady = false;
let webPushLib = null;
async function getWebPush(env = process.env) {
  if (!webPushLib) {
    const mod = await import('web-push');
    webPushLib = mod?.sendNotification ? mod : mod?.default;
  }
  if (!webPushReady) {
    webPushLib.setVapidDetails(
      String(env.FIVEK_VERDE_VAPID_SUBJECT || 'mailto:admin@la-vuelta-verde.onrender.com'),
      String(env.FB_WEB_PNS_PUBLIC || '').trim(),
      String(env.FB_WEB_PNS_PRIVATE || '').trim()
    );
    webPushReady = true;
  }
  return webPushLib;
}

export async function sendWebPush(subscriptions, { title, body, url = '/' } = {}, env = process.env) {
  const subs = Array.isArray(subscriptions) ? subscriptions : [];
  if (!subs.length) return { sent: 0, failed: 0, invalidEndpoints: [], skipped: true };
  if (!webPushConfigured(env)) return { sent: 0, failed: subs.length, invalidEndpoints: [], skipped: true, error: 'WEB_PUSH_NOT_CONFIGURED' };
  let lib;
  try {
    lib = await getWebPush(env);
  } catch {
    return { sent: 0, failed: subs.length, invalidEndpoints: [], error: 'WEB_PUSH_INIT_FAILED' };
  }
  const payload = JSON.stringify({ title: String(title || ''), body: String(body || ''), url: String(url || '/') });
  let sent = 0;
  let failed = 0;
  const invalidEndpoints = [];
  const errors = [];
  for (const sub of subs) {
    if (!sub?.endpoint || !sub?.p256dh || !sub?.auth) { errors.push('SUBSCRIPTION_INVALID'); failed += 1; continue; }
    try {
      await lib.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
      sent += 1;
    } catch (err) {
      const code = Number(err?.statusCode || 0);
      if (code === 404 || code === 410) invalidEndpoints.push(sub.endpoint);
      errors.push(code ? `HTTP_${code}` : 'SEND_ERROR');
      failed += 1;
    }
  }
  return { sent, failed, invalidEndpoints, errors };
}
