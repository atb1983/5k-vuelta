import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCourses, resetCoursesCache } from './courses.service.mjs';

test('loadCourses returns the configured selectable courses', () => {
  resetCoursesCache();
  const courses = loadCourses();
  assert.ok(courses.length >= 1);
  const main = courses.find((c) => c.id === 'ciudad-real-playa-park');
  assert.ok(main);
  assert.match(main.name, /Ciudad Real/);
  assert.equal(main.distanceKm, 5);
  assert.ok(main.locationName);
});
