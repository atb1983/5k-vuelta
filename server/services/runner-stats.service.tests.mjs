import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRunnerStats } from './runner-stats.service.mjs';

test('buildRunnerStats returns null without user', () => {
  assert.equal(buildRunnerStats({}), null);
});

test('buildRunnerStats builds history and per-course PB', () => {
  const user = { _id: 'u1', runnerId: 'R1', firstName: 'Ana', lastName: 'Lopez', showFullName: true, totalRuns: 2 };
  const events = [
    { editionNumber: 2, date: '2026-01-10T09:00:00Z', courseSlug: 'cr', distanceKm: 5, finishers: [{ user: 'u1', position: 2, timeSeconds: 1200, paceSecondsPerKm: 240, isPB: false }] },
    { editionNumber: 1, date: '2026-01-03T09:00:00Z', courseSlug: 'cr', distanceKm: 5, finishers: [{ user: 'u1', position: 3, timeSeconds: 1300, paceSecondsPerKm: 260, isPB: false }] },
  ];
  const out = buildRunnerStats({ user, events, courses: [{ slug: 'cr', name: 'Ciudad Real' }] });
  assert.ok(out);
  assert.equal(out.history.length, 2);
  assert.equal(out.history[0].editionNumber, 2);
  assert.equal(out.history[1].isEventPB, false);
  assert.equal(out.history[0].isEventPB, true);
  assert.equal(out.runner.pbSeconds, 1200);
  assert.equal(out.runner.totalLocations, 1);
});

test('buildRunnerStats collects volunteer history', () => {
  const user = { _id: 'u1', runnerId: 'R1', showFullName: false, totalRuns: 0 };
  const volunteerEvents = [
    { editionNumber: 1, date: '2026-01-03T09:00:00Z', courseSlug: 'cr', locationName: 'CR', volunteers: [{ runnerId: 'R1', role: 'Escáner' }] },
  ];
  const out = buildRunnerStats({ user, volunteerEvents });
  assert.equal(out.volunteerHistory.length, 1);
  assert.equal(out.volunteerHistory[0].role, 'Escáner');
  assert.equal(out.runner.volunteerCount, 1);
});

test('buildRunnerStats counts runs and volunteer events from every course toward milestones', () => {
  const user = { _id: 'u1', runnerId: 'R1', showFullName: false, totalRuns: 1, volunteerCount: 1 };
  const events = [
    { editionNumber: 1, date: '2026-01-03T09:00:00Z', courseSlug: 'cr', distanceKm: 5, finishers: [{ user: 'u1', position: 1, timeSeconds: 1300 }] },
    { editionNumber: 1, date: '2026-01-10T09:00:00Z', courseSlug: 'sim-abc', distanceKm: 5, finishers: [{ user: 'u1', position: 2, timeSeconds: 1400 }] },
  ];
  const volunteerEvents = [
    { editionNumber: 1, date: '2026-01-03T09:00:00Z', courseSlug: 'cr', volunteers: [{ runnerId: 'R1', role: 'Meta' }] },
    { editionNumber: 1, date: '2026-01-10T09:00:00Z', courseSlug: 'sim-abc', volunteers: [{ runnerId: 'R1', role: 'Escáner' }] },
  ];
  const out = buildRunnerStats({ user, events, volunteerEvents });
  assert.equal(out.runner.totalRuns, 2);
  assert.equal(out.runner.totalLocations, 2);
  assert.equal(out.runner.nextMilestone, 10);
  assert.equal(out.runner.volunteerCount, 2);
  assert.equal(out.runner.volunteerNextMilestone, 10);
});