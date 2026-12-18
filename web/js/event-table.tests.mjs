import test from 'node:test';
import assert from 'node:assert/strict';
import { filterAndSortFinishers } from './event-table.js';

const rows = [
  { position: 2, displayName: 'Ana Uno', runnerId: 'A1', club: 'Club Verde', timeSeconds: 1300, ageGrade: 72.5, genderPosition: 1 },
  { position: 1, displayName: 'Ben Dos', runnerId: 'B2', club: '', timeSeconds: 1200, ageGrade: 70, genderPosition: 1 },
  { position: 3, displayName: 'Carla Tres', runnerId: 'C3', club: 'Club Norte', timeSeconds: 1400, ageGrade: 75, genderPosition: 2 },
];

test('filterAndSortFinishers filters by name, runnerId and club', () => {
  assert.deepEqual(filterAndSortFinishers(rows, { query: 'ana' }).map((r) => r.runnerId), ['A1']);
  assert.deepEqual(filterAndSortFinishers(rows, { query: 'c3' }).map((r) => r.runnerId), ['C3']);
  assert.deepEqual(filterAndSortFinishers(rows, { query: 'club' }).map((r) => r.runnerId).sort(), ['A1', 'C3']);
  assert.deepEqual(filterAndSortFinishers(rows, { query: 'zzz' }), []);
});

test('filterAndSortFinishers sorts by requested key', () => {
  assert.deepEqual(filterAndSortFinishers(rows, { sort: 'position' }).map((r) => r.position), [1, 2, 3]);
  assert.deepEqual(filterAndSortFinishers(rows, { sort: 'time' }).map((r) => r.position), [1, 2, 3]);
  assert.deepEqual(filterAndSortFinishers(rows, { sort: 'ageGrade' }).map((r) => r.position), [3, 2, 1]);
  assert.deepEqual(filterAndSortFinishers(rows, { sort: 'genderPosition' }).map((r) => r.position), [1, 2, 3]);
});
