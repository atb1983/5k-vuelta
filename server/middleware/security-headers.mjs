// Baseline security headers for every response.
// CSP allows the sources the app really uses: self-hosted shell, Leaflet map tiles
// (Esri imagery + OpenStreetMap), Cloudflare Turnstile and inline theme/UI styles.
export function buildCsp(env = process.env) {
  const isProd = String(env.NODE_ENV || '') === 'production';
  const directives = [
    "default-src 'self'",
    "script-src 'self' https://challenges.cloudflare.com https://accounts.google.com",
    // 'unsafe-inline' is still needed for dynamic inline styles in the UI.
    // Refactor those styles to classes or nonces before removing it.
    "style-src-elem 'self' 'unsafe-inline' https://accounts.google.com",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob: https: https://server.arcgisonline.com https://*.arcgisonline.com https://*.tile.openstreetmap.org",
    "font-src 'self' data:",
    "connect-src 'self' https://challenges.cloudflare.com https://accounts.google.com",
    "frame-src https://challenges.cloudflare.com https://accounts.google.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ];
  if (isProd) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}

export function createSecurityHeaders(env = process.env) {
  const isProd = String(env.NODE_ENV || '') === 'production';
  const csp = buildCsp(env);
  return function securityHeaders(_req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Content-Security-Policy', csp);
    if (isProd) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    next();
  };
}
