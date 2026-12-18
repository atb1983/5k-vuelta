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
  const page = (file) => (_req, res) => res.sendFile(path.join(webDir, file));
  const def = () => encodeURIComponent(defaultCourseSlug());
  // Landing = the 5K home page. The course page is one click away.
  router.get('/', page('index.html'));
  router.get('/results', (_req, res) => res.redirect(302, `/5k-verde/course/${def()}/results/`));
  router.get('/results/latest', (_req, res) => res.redirect(302, `/5k-verde/course/${def()}/results/latest`));
  router.get('/results/:date', (req, res) => res.redirect(302, `/5k-verde/course/${def()}/results/${encodeURIComponent(req.params.date)}/`));
  router.get('/events', (_req, res) => res.redirect(301, '/5k-verde/results/'));
  router.get('/events/:editionNumber', page('event-detail.html'));
  router.get('/course', (_req, res) => res.redirect(302, `/5k-verde/course/${def()}/`));
  router.get('/course/:slug', page('course.html'));
  router.get('/course/:slug/', page('course.html'));
  router.get('/course/:slug/results', page('events.html'));
  router.get('/course/:slug/results/', page('events.html'));
  router.get('/course/:slug/results/latest', page('event-detail.html'));
  router.get('/course/:slug/results/:date', page('event-detail.html'));
  router.get('/course/:slug/results/:date/', page('event-detail.html'));
  router.get('/courses', (_req, res) => {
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
  router.get('/news', (_req, res) => res.redirect(302, `/5k-verde/course/${def()}/news/`));
  router.get('/course/:slug/news', page('news.html'));
  router.get('/course/:slug/news/', page('news.html'));
  router.get('/walk', (_req, res) => res.redirect(302, `/5k-verde/course/${def()}/walk/`));
  router.get('/course/:slug/walk', page('walk.html'));
  router.get('/course/:slug/walk/', page('walk.html'));
  router.get('/about', page('about.html'));
  router.get('/privacy', page('privacy.html'));
  router.get('/cookies', page('cookies.html'));
  router.get('/terms', page('terms.html'));
  router.get('/contact', page('contact.html'));
  router.get('/safeguarding', page('safeguarding.html'));
  return router;
}
