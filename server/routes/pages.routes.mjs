import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '../../web');
const courseConfigPath = path.resolve(__dirname, '../../data/course-config.json');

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

export function createPageRoutes(_deps = {}) {
  const router = express.Router();
  const page = (file) => (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    return res.sendFile(path.join(webDir, file));
  };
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
  router.get('/events', (_req, res) => res.redirect(301, '/5k-verde/results/'));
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
  router.get('/course/:slug', (_req, res) => res.redirect(301, '/5k-verde/course/'));
  router.get('/course/:slug/', (_req, res) => res.redirect(301, '/5k-verde/course/'));
  router.get('/course/:slug/results', (_req, res) => res.redirect(301, '/5k-verde/results/'));
  router.get('/course/:slug/results/', (_req, res) => res.redirect(301, '/5k-verde/results/'));
  router.get('/course/:slug/results/latest', (_req, res) => res.redirect(301, '/5k-verde/results/latest'));
  router.get('/course/:slug/results/:date', (req, res) => res.redirect(301, `/5k-verde/results/${encodeURIComponent(req.params.date)}/`));
  router.get('/course/:slug/results/:date/', (req, res) => res.redirect(301, `/5k-verde/results/${encodeURIComponent(req.params.date)}/`));
  router.get('/course/:slug/news', (_req, res) => res.redirect(301, '/5k-verde/news/'));
  router.get('/course/:slug/news/', (_req, res) => res.redirect(301, '/5k-verde/news/'));
  router.get('/course/:slug/walk', (_req, res) => res.redirect(301, '/5k-verde/walk/'));
  router.get('/course/:slug/walk/', (_req, res) => res.redirect(301, '/5k-verde/walk/'));
  router.get('/courses', (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    return res.sendFile(path.join(webDir, 'courses.html'));
  });
  router.get('/parkrunner/:runnerId', page('runner-profile.html'));
  router.get('/runners/:runnerId', (req, res) => res.redirect(301, `/5k-verde/parkrunner/${encodeURIComponent(req.params.runnerId)}/`));
  router.get('/me', page('me.html'));
  router.get('/me/', page('me.html'));
  router.get('/activities', page('activities.html'));
  router.get('/activities/', page('activities.html'));
  router.get('/me/activities', page('activities.html'));
  router.get('/me/activities/', page('activities.html'));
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
