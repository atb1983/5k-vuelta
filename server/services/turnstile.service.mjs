export async function verifyTurnstileToken({ token, remoteIp, hostname, env }) {
  const host = String(hostname || '').toLowerCase().replace(/:\d+$/, '');
  const ip = String(remoteIp || '').trim();
  const secret = String(env.TURNSTILE_SECRET_KEY || '').trim();
  const siteKey = String(env.TURNSTILE_SITE_KEY || '').trim();
  const isProd = String(env.NODE_ENV || '') === 'production';
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1'
    || ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  // Local bypass is only for development. In production a spoofed Host/forwarded
  // IP header must never skip Turnstile.
  if (isLocal && !isProd) return { ok: true, skipped: true };
  if (!secret) {
    // Fail closed in production; allow local dev when not configured.
    if (isProd) return { ok: false, error: 'TURNSTILE_NOT_CONFIGURED' };
    return { ok: true, skipped: true };
  }
  if (!siteKey) {
    // Without a site key the browser cannot render a widget, so a token can never arrive.
    if (isProd) return { ok: false, error: 'TURNSTILE_NOT_CONFIGURED' };
    return { ok: true, skipped: true };
  }
  const body = new URLSearchParams();
  body.set('secret', secret);
  body.set('response', String(token || ''));
  if (remoteIp) body.set('remoteip', String(remoteIp));

  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: !!data.success, data };
  } catch {
    return { ok: false, error: 'TURNSTILE_VERIFY_FAILED' };
  } finally {
    clearTimeout(t);
  }
}
