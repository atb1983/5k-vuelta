import test from 'node:test';
import assert from 'node:assert/strict';
import { recalcStatsFromEvents } from './recalc.service.mjs';
import { milestone } from './stats.service.mjs';

test('recalcStatsFromEvents recomputes PB/first-timer/positions deterministically', () => {
  const users = [
    { _id: 'u1', runnerId: 'A1', firstName: 'Ana', lastName: 'Uno', showFullName: true, gender: 'Female', birthYear: 1990, club: 'Club A' },
    { _id: 'u2', runnerId: 'B2', firstName: 'Ben', lastName: 'Dos', showFullName: false, gender: 'Male', birthYear: 1985, club: '' },
  ];
  const events = [
    {
      editionNumber: 1,
      date: '2026-06-13T08:00:00.000Z',
      distanceKm: 5,
      finishers: [
        { position: 1, user: 'u2', runnerIdSnapshot: 'B2', timeSeconds: 1200 },
        { position: 2, user: 'u1', runnerIdSnapshot: 'A1', timeSeconds: 1300 },
      ],
    },
    {
      editionNumber: 2,
      date: '2026-06-20T08:00:00.000Z',
      distanceKm: 5,
      finishers: [
        { position: 1, user: 'u1', runnerIdSnapshot: 'A1', timeSeconds: 1250 }, // PB for u1
        { position: 2, user: 'u2', runnerIdSnapshot: 'B2', timeSeconds: 1250 }, // slower than PB
      ],
    },
  ];

  const out = recalcStatsFromEvents({ events, users });
  assert.equal(out.events.length, 2);

  const e1 = out.events[0];
  assert.equal(e1.finishers[0].isFirstTimer, true);
  assert.equal(e1.finishers[0].isPB, false);
  assert.equal(e1.finishers[0].userTotalRunsAtEvent, 1);
  assert.equal(e1.finishers[0].genderPosition, 1);
  assert.equal(e1.finishers[1].genderPosition, 1); // first female

  const e2 = out.events[1];
  const u1e2 = e2.finishers.find((f) => f.user === 'u1');
  const u2e2 = e2.finishers.find((f) => f.user === 'u2');
  assert.equal(u1e2.isFirstTimer, false);
  assert.equal(u1e2.isPB, true);
  assert.equal(u1e2.userTotalRunsAtEvent, 2);
  assert.equal(u2e2.isPB, false);
  assert.equal(u2e2.userCurrentPBSeconds, 1200);

  const u1 = users.find((u) => u._id === 'u1');
  const u2 = users.find((u) => u._id === 'u2');
  assert.equal(u1.totalRuns, 2);
  assert.equal(u1.pbSeconds, 1250);
  assert.equal(u1.bestPosition, 1);
  assert.equal(u2.totalRuns, 2);
  assert.equal(u2.pbSeconds, 1200);
  assert.equal(u2.bestPosition, 1);
});

test('recalcStatsFromEvents refreshes PB and runner snapshots for corrected events', () => {
  const users = [
    { _id: 'u1', runnerId: 'A1', firstName: 'Ana', lastName: 'New', showFullName: true, gender: 'Female', birthYear: 1990, club: 'Club A' },
  ];
  const events = [
    {
      editionNumber: 1,
      date: '2026-06-13T08:00:00.000Z',
      distanceKm: 5,
      status: 'corrected',
      finishers: [
        { position: 1, user: 'u1', runnerIdSnapshot: 'A1', displayNameSnapshot: 'Old Name', timeSeconds: 1100, isPB: false, isFirstTimer: false },
      ],
    },
  ];
  const out = recalcStatsFromEvents({ events, users });
  const f = out.events[0].finishers[0];
  assert.equal(f.isFirstTimer, true);
  assert.equal(f.isPB, false);
  assert.equal(f.userCurrentPBSeconds, 1100);
  assert.equal(f.userTotalRunsAtEvent, 1);
  assert.equal(f.displayNameSnapshot, 'Ana New');
  assert.equal(users[0].pbSeconds, 1100);
});

test('recalcStatsFromEvents repairs missing snapshots on frozen published events without overwriting existing values', () => {
  const users = [
    { _id: 'u1', runnerId: 'A1', firstName: 'Ana', lastName: 'Uno', showFullName: true, gender: 'Female', birthYear: 1990, club: 'Club A' },
  ];
  const events = [
    {
      editionNumber: 7,
      date: '2026-06-13T08:00:00.000Z',
      distanceKm: 5,
      status: 'published',
      finishers: [
        { position: 1, user: 'u1', runnerIdSnapshot: '', displayNameSnapshot: '', timeSeconds: 1300, ageGroupSnapshot: '', clubSnapshot: '' },
      ],
    },
  ];
  const out = recalcStatsFromEvents({ events, users });
  const f = out.events[0].finishers[0];
  // repaired missing snapshots
  assert.equal(f.userTotalRunsAtEvent, 1);
  assert.equal(f.displayNameSnapshot, 'Ana Uno');
  assert.equal(f.runnerIdSnapshot, 'A1');
  assert.equal(f.ageGroupSnapshot, 'VW35-39');
  assert.equal(f.clubSnapshot, 'Club A');
  assert.equal(f.isFirstTimer, true);
  assert.equal(typeof f.ageGrade, 'number');
  // user totals still recomputed
  assert.equal(users[0].totalRuns, 1);
  assert.equal(users[0].pbSeconds, 1300);
});

test('recalcStatsFromEvents combines runs from all courses toward milestones', () => {
  const users = [
    { _id: 'u1', runnerId: 'A1', firstName: 'Ana', lastName: 'Uno', showFullName: true, gender: 'Female', birthYear: 1990, club: '', simulatedBaseRuns: 8 },
  ];
  const events = [
    {
      editionNumber: 1,
      date: '2026-06-13T08:00:00.000Z',
      courseSlug: 'ciudad-real-playa-park',
      distanceKm: 5,
      status: 'published',
      finishers: [{ position: 1, user: 'u1', timeSeconds: 1300 }],
      volunteers: [{ runnerId: 'A1', role: 'Meta' }],
    },
    {
      editionNumber: 1,
      date: '2026-06-20T08:00:00.000Z',
      courseSlug: 'sim-abc123',
      distanceKm: 5,
      status: 'published',
      finishers: [{ position: 1, user: 'u1', timeSeconds: 1320 }],
      volunteers: [{ runnerId: 'A1', role: 'Escáner' }],
    },
  ];
  recalcStatsFromEvents({ events, users });
  assert.equal(users[0].totalRuns, 10);
  assert.equal(milestone(users[0].totalRuns), 10);
  assert.equal(users[0].volunteerCount, 2);
});
