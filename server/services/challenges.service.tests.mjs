import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChallenges, longestTouristStreak } from './challenges.service.mjs';
import { buildRunnerStats } from './runner-stats.service.mjs';

test('longestTouristStreak counts consecutive different locations', () => {
  assert.equal(longestTouristStreak([
    { date: '2026-01-03', courseSlug: 'a' },
    { date: '2026-01-10', courseSlug: 'b' },
    { date: '2026-01-17', courseSlug: 'c' },
  ]), 3);
  assert.equal(longestTouristStreak([
    { date: '2026-01-03', courseSlug: 'a' },
    { date: '2026-01-10', courseSlug: 'a' },
  ]), 1);
});

test('buildChallenges tracks tourist and volunteer progress', () => {
  const list = buildChallenges({
    history: [
      { date: '2026-01-03', courseSlug: 'a' },
      { date: '2026-01-10', courseSlug: 'b' },
    ],
    volunteerEvents: [
      { courseSlug: 'a', role: 'Escáner' },
      { courseSlug: 'b', role: 'Meta' },
      { courseSlug: 'a', role: 'Meta' },
    ],
    totalRuns: 2,
  });
  const byId = Object.fromEntries(list.map((c) => [c.id, c]));
  assert.equal(byId.tourist.done, true);
  assert.equal(byId['tourist-streak'].value, 2);
  assert.equal(byId['volunteer-25'].value, 3);
  assert.equal(byId['volunteer-roles'].value, 2);
  assert.equal(byId['volunteer-ratio'].value, 60);
});

test('buildChallenges tracks PR, easy pace, speed and seasonal challenges', () => {
  const list = buildChallenges({
    history: [
      { date: '2025-10-28T08:00:00Z', courseSlug: 'a', timeSeconds: 1500, paceSecondsPerKm: 300, isPB: true },
      { date: '2025-12-20T08:00:00Z', courseSlug: 'a', timeSeconds: 2100, paceSecondsPerKm: 420, isEventPB: true },
      { date: '2026-01-03T08:00:00Z', courseSlug: 'b', timeSeconds: 2400, paceSecondsPerKm: 480 },
      { date: '2026-07-04T08:00:00Z', courseSlug: 'b', timeSeconds: 2520, paceSecondsPerKm: 504 },
    ],
    totalRuns: 4,
  });
  const byId = Object.fromEntries(list.map((c) => [c.id, c]));
  assert.equal(byId['pr-hunter'].value, 2);
  assert.equal(byId['easy-pace'].value, 3);
  assert.equal(byId['sub-30'].done, true);
  assert.equal(byId.constant.value, 4);
  assert.equal(byId.halloween.done, true);
  assert.equal(byId.christmas.done, true);
  assert.equal(byId.summer.value, 1);
});

test('buildRunnerStats computes pace, event PB and volunteer history', () => {
  const user = { _id: 'u1', runnerId: 'V1', firstName: 'Ana', lastName: 'Uno', showFullName: true, totalRuns: 2, pbSeconds: 1500 };
  const events = [
    { editionNumber: 2, date: '2026-01-10T08:00:00Z', courseSlug: 'a', distanceKm: 5, finishers: [{ user: 'u1', position: 3, timeSeconds: 1500, ageGrade: 60, isPB: true }] },
    { editionNumber: 1, date: '2026-01-03T08:00:00Z', courseSlug: 'a', distanceKm: 5, finishers: [{ user: 'u1', position: 5, timeSeconds: 1600, ageGrade: 55, isPB: false }] },
  ];
  const volunteerEvents = [
    { editionNumber: 1, date: '2026-01-03T08:00:00Z', courseSlug: 'a', volunteers: [{ runnerId: 'V1', role: 'Meta' }] },
  ];
  const stats = buildRunnerStats({ user, events, volunteerEvents, courses: [{ slug: 'a', name: 'Parque A' }] });
  assert.equal(stats.history.length, 2);
  assert.equal(stats.history[0].paceSecondsPerKm, 300);
  assert.equal(stats.history[0].isEventPB, true);
  assert.equal(stats.history[1].isEventPB, false);
  assert.equal(stats.runner.volunteerCount, 1);
  assert.equal(stats.runner.totalLocations, 1);
  assert.equal(stats.runner.pbCourseName, 'Parque A');
  assert.equal(stats.volunteerHistory.length, 1);
});
