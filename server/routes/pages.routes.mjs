import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eventsRepo } from '../repositories/events.repo.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '../../web');
const courseConfigPath = path.resolve(__dirname, '../../data/course-config.json');
const htmlCache = new Map();

function readCourseConfig() {
  try { return JSON.parse(fs.readFileSync(courseConfigPath, 'utf8')); } catch { return null; }
}

function defaultCourseSlug() {
  const raw = readCourseConfig();
  const slug = String(raw?.defaultCourseSlug || '').trim();
  if (slug) return slug;
  const first = Array.isArray(raw?.courses) ? raw.courses[0] : null;
  return String(first?.course?.slug || first?.slug || 'ciudad-real-playa-park').trim() || 'ciudad-real-playa-park';
}

function configuredCourses() {
  const raw = readCourseConfig();
  const list = Array.isArray(raw?.courses) ? raw.courses : [];
  return list.map((c) => ({ slug: String(c?.course?.slug || c?.slug || '').trim(), name: String(c?.course?.name || c?.name || '').trim() })).filter((c) => c.slug);
}

function escapeAttr(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeXml(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function resolveOrigin(req) {
  const configured = String(process.env.APP_BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  return `${req.protocol}://${req.get('host')}`;
}

const PRIVATE_PREFIXES = ['/admin', '/me', '/qr', '/barcode', '/my-profile', '/login', '/register', '/forgot-password', '/reset-password', '/offline', '/activities'];
function isPrivatePath(pathname) {
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function readHtml(file) {
  if (htmlCache.has(file)) return htmlCache.get(file);
  const html = fs.readFileSync(path.join(webDir, file), 'utf8');
  htmlCache.set(file, html);
  return html;
}

function renderPage(req, file) {
  const origin = resolveOrigin(req);
  let html = readHtml(file).replace(/%APP_ORIGIN%/g, origin);
  const privatePage = isPrivatePath(req.path);
  const tags = [];
  tags.push(privatePage
    ? '<meta name="robots" content="noindex, nofollow">'
    : '<meta name="robots" content="index, follow, max-image-preview:large">');
  if (!privatePage) {
    const canonical = `${origin}${req.path === '/' ? '/' : req.path}`;
    const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
    const title = titleMatch ? titleMatch[1] : '5K La Vuelta Verde';
    const description = descMatch ? descMatch[1] : '';
    tags.push(`<link rel="canonical" href="${escapeAttr(canonical)}">`);
    tags.push(`<meta property="og:url" content="${escapeAttr(canonical)}">`);
    tags.push('<meta property="og:type" content="website">');
    tags.push('<meta property="og:site_name" content="5K La Vuelta Verde">');
    tags.push('<meta property="og:locale" content="es_ES">');
    tags.push(`<meta property="og:title" content="${escapeAttr(title)}">`);
    if (description) tags.push(`<meta property="og:description" content="${escapeAttr(description)}">`);
    tags.push(`<meta property="og:image" content="${escapeAttr(`${origin}/img/icon-512.png`)}">`);
    tags.push('<meta name="twitter:card" content="summary">');
    tags.push(`<meta name="twitter:title" content="${escapeAttr(title)}">`);
    if (description) tags.push(`<meta name="twitter:description" content="${escapeAttr(description)}">`);
  }
  html = html.replace(/<\/head>/i, `${tags.join('\n  ')}\n</head>`);
  return html;
}

const SITEMAP_PATHS = ['/', '/results/', '/news/', '/courses', '/course/', '/volunteer', '/about', '/contact', '/safeguarding', '/privacy', '/cookies', '/terms', '/walk/', '/instalar/'];

export function createPageRoutes(_deps = {}) {
  const router = express.Router();
  const page = (file) => (req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(renderPage(req, file));
  };

  router.get('/robots.txt', (req, res) => {
    const origin = resolveOrigin(req);
    const disallow = ['/api/', '/admin', '/me', '/qr', '/barcode', '/my-profile', '/login', '/register', '/forgot-password', '/reset-password', '/offline'];
    res.set('Cache-Control', 'public, max-age=3600');
    res.type('text/plain').send([
      'User-agent: *',
      'Allow: /',
      ...disallow.map((p) => `Disallow: ${p}`),
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n'));
  });

  router.get('/sitemap.xml', async (req, res) => {
    const origin = resolveOrigin(req);
    const urls = SITEMAP_PATHS.map((p) => `${origin}${p}`);
    try {
      const events = await eventsRepo.listEventsLean();
      for (const ev of events || []) {
        const date = String(ev.date || '').slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) urls.push(`${origin}/results/${date}/`);
        const edition = Number(ev.editionNumber);
        if (Number.isInteger(edition) && edition > 0) urls.push(`${origin}/events/${edition}`);
      }
    } catch { /* keep static URLs */ }
    const unique = [...new Set(urls)];
    res.set('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${unique.map((loc) => `  <url><loc>${escapeXml(loc)}</loc></url>`).join('\n')}\n</urlset>\n`);
  });

  // Landing = the 5K home page. Canonical URLs never include a course slug.
  router.get('/', page('index.html'));
  router.get('/course', page('course.html'));
  router.get('/course/', page('course.html'));
  router.get('/results', page('events.html'));
  router.get('/results/', page('events.html'));
  router.get('/results/latest', page('event-detail.html'));
  router.get('/results/latest/', page('event-detail.html'));
  router.get('/results/:date', page('event-detail.html'));
  router.get('/results/:date/', page('event-detail.html'));
  router.get('/events', (_req, res) => res.redirect(301, '/results/'));
  router.get('/events/:editionNumber', page('event-detail.html'));
  router.get('/news', page('news.html'));
  router.get('/news/', page('news.html'));
  router.get('/walk', page('walk.html'));
  router.get('/walk/', page('walk.html'));
  router.get('/instalar', page('app.html'));
  router.get('/instalar/', page('app.html'));
  router.get('/offline', page('offline.html'));
  router.get('/offline/', page('offline.html'));
  // Legacy slug URLs: hide the course slug and keep one canonical path.
  router.get('/course/:slug', (_req, res) => res.redirect(301, '/course/'));
  router.get('/course/:slug/', (_req, res) => res.redirect(301, '/course/'));
  router.get('/course/:slug/results', (_req, res) => res.redirect(301, '/results/'));
  router.get('/course/:slug/results/', (_req, res) => res.redirect(301, '/results/'));
  router.get('/course/:slug/results/latest', (_req, res) => res.redirect(301, '/results/latest'));
  router.get('/course/:slug/results/:date', (req, res) => res.redirect(301, `/results/${encodeURIComponent(req.params.date)}/`));
  router.get('/course/:slug/results/:date/', (req, res) => res.redirect(301, `/results/${encodeURIComponent(req.params.date)}/`));
  router.get('/course/:slug/news', (_req, res) => res.redirect(301, '/news/'));
  router.get('/course/:slug/news/', (_req, res) => res.redirect(301, '/news/'));
  router.get('/course/:slug/walk', (_req, res) => res.redirect(301, '/walk/'));
  router.get('/course/:slug/walk/', (_req, res) => res.redirect(301, '/walk/'));
  router.get('/courses', page('courses.html'));
  router.get('/parkrunner/:runnerId', page('runner-profile.html'));
  const deps = _deps;
  const clubPage = async (req, res) => {
    res.set('Cache-Control', 'no-cache');
    const slug = String(req.params.slug || '').trim().toLowerCase();
    let club = null;
    try {
      const clubs = await (deps.clubsRepo || { list: async () => [] }).list(true);
      club = (clubs || []).find((c) => String(c.slug || '').toLowerCase() === slug
        || String(c.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-') === slug);
    } catch {}
    let html = readHtml('club.html').replace(/%APP_ORIGIN%/g, resolveOrigin(req));
    const privatePage = isPrivatePath(req.path);
    const tags = [];
    tags.push(privatePage ? '<meta name="robots" content="noindex, nofollow">' : '<meta name="robots" content="index, follow, max-image-preview:large">');
    if (!privatePage) {
      const origin = resolveOrigin(req);
      const canonical = `${origin}${req.path === '/' ? '/' : req.path}`;
      const title = club ? `${club.name} · 5K La Vuelta Verde` : 'Club · 5K La Vuelta Verde';
      const description = club ? `${club.type || 'Club'}${club.location ? ' · ' + club.location : ''}` : 'Club de running';
      tags.push(`<link rel="canonical" href="${escapeAttr(canonical)}">`);
      tags.push(`<meta property="og:url" content="${escapeAttr(canonical)}">`);
      tags.push('<meta property="og:type" content="website">');
      tags.push('<meta property="og:site_name" content="5K La Vuelta Verde">');
      tags.push('<meta property="og:locale" content="es_ES">');
      tags.push(`<meta property="og:title" content="${escapeAttr(title)}">`);
      if (description) tags.push(`<meta property="og:description" content="${escapeAttr(description)}">`);
      tags.push(`<meta property="og:image" content="${escapeAttr(`${origin}/img/icon-512.png`)}">`);
      tags.push('<meta name="twitter:card" content="summary">');
      tags.push(`<meta name="twitter:title" content="${escapeAttr(title)}">`);
      if (description) tags.push(`<meta name="twitter:description" content="${escapeAttr(description)}">`);
    }
    html = html.replace(/<\/head>/i, `${tags.join('\n  ')}\n</head>`);
    // Render club content server-side so the page works even with stale/broken JS.
    const typeLabel = { running: 'Club / grupo de running', athletics: 'Atletismo', trail: 'Trail', other: 'Otro' };
    const clubHtml = club
      ? `
      <div class="vk-club-public">
        ${club.logoUrl ? `<img src="${escapeAttr(String(club.logoUrl))}" alt="${escapeAttr(String(club.name || ''))}" class="vk-club-public-logo">` : `<div class="vk-club-public-badge">${escapeXml(String(club.name || '?').slice(0, 2).toUpperCase())}</div>`}
        <h1>${escapeXml(String(club.name || 'Club'))}</h1>
        <p class="vk-help">${escapeXml(typeLabel[club.type] || String(club.type || 'Club'))}${club.location ? ' · ' + escapeXml(String(club.location)) : ''}</p>
        <div class="vk-actions">
          ${club.website ? `<a class="vk-btn" href="${escapeAttr(String(club.website))}" target="_blank" rel="noopener noreferrer">Web</a>` : ''}
          ${club.stravaUrl ? `<a class="vk-btn" href="${escapeAttr(String(club.stravaUrl))}" target="_blank" rel="noopener noreferrer">Strava</a>` : ''}
        </div>
      </div>`
      : `
      <div class="vk-club-public vk-club-public--empty">
        <div class="vk-club-public-badge" aria-hidden="true">?</div>
        <h1>${escapeXml(slug.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) || 'Club')}</h1>
        <p class="vk-help">Este club todavía no tiene página en 5K La Vuelta Verde.</p>
        <div class="vk-actions">
          <a class="vk-btn" href="/results/">Ver resultados</a>
          <a class="vk-btn" href="/">Ir al inicio</a>
        </div>
      </div>`;
    html = html.replace('<div id="club-content"><p class="vk-help">Cargando…</p></div>', `<div id="club-content">${clubHtml}\n    </div>`);

    // Inject club data as a non-executable JSON block (CSP-friendly) and as a meta tag fallback.
    if (club) {
      const json = JSON.stringify(club).replace(/</g, '\\u003c');
      const block = `<script type="application/json" id="club-data">${json}</script>`;
      const meta = `<meta name="club-data" content="${escapeAttr(JSON.stringify(club))}">`;
      html = html.replace('</head>', `${meta}\n</head>`);
      if (html.includes('<script src="/js/club.js">')) {
        html = html.replace('<script src="/js/club.js">', `${block}\n<script src="/js/club.js">`);
      } else {
        html = html.replace('</body>', `${block}\n</body>`);
      }
    }
    res.status(club ? 200 : 404).type('html').send(html);
  };
  router.get('/club/:slug', clubPage);
  router.get('/club/:slug/', clubPage);
  router.get('/runners/:runnerId', (req, res) => res.redirect(301, `/parkrunner/${encodeURIComponent(req.params.runnerId)}/`));
  router.get('/me', page('me.html'));
  router.get('/me/', page('me.html'));
  router.get('/activities', (_req, res) => res.redirect(302, '/me/#historial'));
  router.get('/activities/', (_req, res) => res.redirect(302, '/me/#historial'));
  router.get('/me/activities', (_req, res) => res.redirect(302, '/me/#historial'));
  router.get('/me/activities/', (_req, res) => res.redirect(302, '/me/#historial'));
  router.get('/challenges', page('challenges.html'));
  router.get('/challenges/', page('challenges.html'));
  router.get('/qr', page('qr.html'));
  router.get('/qr/', page('qr.html'));
  router.get('/me/qr', page('qr.html'));
  router.get('/me/qr/', page('qr.html'));
  router.get('/barcode', page('qr.html'));
  router.get('/barcode/', page('qr.html'));
  router.get('/me/barcode', page('qr.html'));
  router.get('/me/barcode/', page('qr.html'));
  router.get('/my-profile', page('me.html'));
  router.get('/my-profile/', page('me.html'));
  router.get('/login', page('login.html'));
  router.get('/register', page('register.html'));
  router.get('/forgot-password', page('forgot-password.html'));
  router.get('/reset-password', page('reset-password.html'));
  router.get('/reset-password/:token', page('reset-password.html'));
  router.get('/volunteer', page('volunteer.html'));
  router.get('/admin', page('admin.html'));
  router.get('/about', page('about.html'));
  router.get('/privacy', page('privacy.html'));
  router.get('/cookies', page('cookies.html'));
  router.get('/terms', page('terms.html'));
  router.get('/contact', page('contact.html'));
  router.get('/safeguarding', page('safeguarding.html'));
  return router;
}
