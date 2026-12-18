import test from 'node:test';
import assert from 'node:assert/strict';
import { ageOnDate, ageGroup, ageGradePercent, computePb, isFirstTimer, milestone, nextMilestone, computeFinisherStats } from './stats.service.mjs';

test('ageOnDate computes age from birth year', () => {
  assert.equal(ageOnDate(1990, '2026-06-13'), 36);
  assert.equal(ageOnDate(null, '2026-06-13'), null);
});

test('ageGroup returns parkrun-style bands', () => {
  assert.equal(ageGroup('Male', 1990, '2026-06-13'), 'VM35-39');
  assert.equal(ageGroup('Female', 1980, '2026-06-13'), 'VW45-49');
  assert.equal(ageGroup('Male', 2018, '2026-06-13'), 'JM10');
  assert.equal(ageGroup('Female', 2013, '2026-06-13'), 'JW11-14');
  assert.equal(ageGroup('Male', 2009, '2026-06-13'), 'JM15-17');
  assert.equal(ageGroup('Male', 2007, '2026-06-13'), 'SM18-19');
  assert.equal(ageGroup('Female', 2003, '2026-06-13'), 'SW20-24');
  assert.equal(ageGroup('Male', 1994, '2026-06-13'), 'SM30-34');
  assert.equal(ageGroup('Female', 1930, '2026-06-13'), 'VW90+');
  assert.equal(ageGroup('', 2000, '2026-06-13'), '');
  assert.equal(ageGroup('Other', 2000, '2026-06-13'), '');
});

test('ageGradePercent returns a positive percentage', () => {
  const pct = ageGradePercent('Male', 1990, '2026-06-13', 20 * 60);
  assert.equal(typeof pct, 'number');
  assert.ok(pct > 0 && pct < 200);
});

test('computePb handles first timer and PB', () => {
  assert.deepEqual(computePb(0, null, 1500), { isPB: false, newPbSeconds: 1500 });
  assert.deepEqual(computePb(2, 1600, 1500), { isPB: true, newPbSeconds: 1500 });
  assert.deepEqual(computePb(2, 1500, 1600), { isPB: false, newPbSeconds: 1500 });
});

test('isFirstTimer', () => {
  assert.equal(isFirstTimer(0), true);
  assert.equal(isFirstTimer(3), false);
});

test('milestones match the published 10/25/50/100/250/500 set', () => {
  assert.equal(milestone(10), 10);
  assert.equal(milestone(11), null);
  assert.equal(milestone(150), null);
  assert.equal(nextMilestone(11), 25);
  assert.equal(nextMilestone(100), 250);
  assert.equal(nextMilestone(500), null);
});

test('golden: PB and age-grade scenarios', () => {
  // first finish establishes PB but is not flagged as New PB
  assert.deepEqual(computePb(0, null, 1500), { isPB: false, newPbSeconds: 1500 });
  // faster than previous PB
  assert.deepEqual(computePb(5, 1500, 1499), { isPB: true, newPbSeconds: 1499 });
  // equal is not PB
  assert.deepEqual(computePb(5, 1500, 1500), { isPB: false, newPbSeconds: 1500 });
  // slower is not PB
  assert.deepEqual(computePb(5, 1500, 1501), { isPB: false, newPbSeconds: 1500 });

  // age groups
  assert.equal(ageGroup('Male', 1985, '2026-06-13'), 'VM40-44');
  assert.equal(ageGroup('Female', 1975, '2026-06-13'), 'VW50-54');

  // age grade is higher for faster times
  const fast = ageGradePercent('Male', 1990, '2026-06-13', 18 * 60);
  const slow = ageGradePercent('Male', 1990, '2026-06-13', 30 * 60);
  assert.ok(fast > slow);
});

test('computeFinisherStats combines age/PB/first-timer', () => {
  const r = computeFinisherStats({ finishersBefore: 0, previousPbSeconds: null, gender: 'Male', birthYear: 1990, date: '2026-06-13', timeSeconds: 22 * 60 });
  assert.equal(r.isFirstTimer, true);
  assert.equal(r.isPB, false);
  assert.equal(r.newPbSeconds, 1320);
  assert.equal(r.ageGroup, 'VM35-39');
  assert.equal(typeof r.ageGrade, 'number');
});
