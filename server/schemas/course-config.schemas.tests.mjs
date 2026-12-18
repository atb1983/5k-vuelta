import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { courseConfigSchema } from './course-config.schemas.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.resolve(__dirname, '../../data/course-config.json');

test('course-config.json validates against schema', () => {
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const parsed = courseConfigSchema.safeParse(raw);
  assert.equal(parsed.success, true);
  const course = Array.isArray(raw?.courses) ? raw.courses[0] : raw;
  assert.equal(course?.map?.osm?.enabled, true);
});
