import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.resolve(__dirname, '../../data/course-config.json');
const legacyPath = path.resolve(__dirname, '../../data/courses.json');
let cached = null;

function normalize(raw) {
  if (!raw) return [];
  if (Array.isArray(raw?.courses) && raw.courses.length && raw.courses[0]?.course) {
    // course-config.json multi-course shape
    return raw.courses.map((c) => ({
      id: String(c?.course?.slug || '').trim(),
      slug: String(c?.course?.slug || '').trim(),
      name: String(c?.course?.name || c?.course?.slug || '').trim(),
      locationName: String(c?.course?.name || '').trim(),
      distanceKm: Number(c?.course?.distanceKm) > 0 ? Number(c?.course?.distanceKm) : 5,
    })).filter((c) => c.id && c.name);
  }
  const list = Array.isArray(raw?.courses) ? raw.courses : [];
  return list
    .filter((course) => course && (typeof course.id === 'string' || typeof course.slug === 'string') && typeof course.name === 'string')
    .map((course) => ({
      id: String(course.id || course.slug).trim(),
      slug: String(course.slug || course.id).trim(),
      name: String(course.name).trim(),
      locationName: String(course.locationName || course.name).trim(),
      distanceKm: Number(course.distanceKm) > 0 ? Number(course.distanceKm) : 5,
    }))
    .filter((course) => course.id && course.name);
}

export function loadCourses() {
  if (cached) return cached;
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    cached = normalize(raw);
  } catch {
    cached = [];
  }
  if (!cached.length) {
    try {
      const raw = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
      cached = normalize(raw);
    } catch {
      cached = [];
    }
  }
  return cached;
}

export function resetCoursesCache() {
  cached = null;
}
