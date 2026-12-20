import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIMULATED_RUNNERS,
  SIMULATED_VOLUNTEERS,
  seedSimulatedRunners,
  nextSaturdayIso,
  seedSimulatedVolunteers,
  deleteSimulatedVolunteers,
  seedSimulatedCourse,
  deleteSimulatedCourses,
} from './simulate.service.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';
import { volunteerRepo } from '../repositories/volunteer.repo.mjs';
import { volunteerRosterRepo } from '../repositories/volunteer-roster.repo.mjs';
import { simulatedCoursesRepo } from '../repositories/simulated-courses.repo.mjs';
import { eventsRepo } from '../repositories/events.repo.mjs';

test('simulated runners include gender, age, club and milestone base runs', () => {
  assert.equal(SIMULATED_RUNNERS.length, 16);
  assert.ok(SIMULATED_RUNNERS.some((r) => r.gender === 'Female'));
  assert.ok(SIMULATED_RUNNERS.some((r) => r.gender === 'Male'));
  const totals = SIMULATED_RUNNERS.map((r) => r.baseRuns + 1);
  for (const milestone of [10, 25, 50, 100, 250, 500]) assert.ok(totals.includes(milestone));
  assert.ok(totals.includes(1));
});

test('simulated runners cover edge cases and stay within profile limits', () => {
  const ids = SIMULATED_RUNNERS.map((r) => r.runnerId);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => /^SIM\d{2}$/.test(id)));
  // Allowed model values for optional profile fields.
  assert.ok(SIMULATED_RUNNERS.every((r) => ['Male', 'Female', 'Other', ''].includes(r.gender)));
  assert.ok(SIMULATED_RUNNERS.every((r) => r.birthYear === null || (Number.isInteger(r.birthYear) && r.birthYear >= 1900 && r.birthYear <= 2100)));
  assert.ok(SIMULATED_RUNNERS.every((r) => String(r.firstName || '').length <= 60 && String(r.lastName || '').length <= 60));
  // Duplicate full name with another runner.
  const names = SIMULATED_RUNNERS.map((r) => `${r.firstName} ${r.lastName}`.trim());
  assert.ok(names.some((name, index) => name && names.indexOf(name) !== index));
  // Weird names: accents, long text, symbols and emoji.
  assert.ok(SIMULATED_RUNNERS.some((r) => /[ñÑáéíóúü'-]/.test(`${r.firstName}${r.lastName}`)));
  assert.ok(SIMULATED_RUNNERS.some((r) => /[<>&"🌱]/.test(`${r.firstName}${r.lastName}`)));
  assert.ok(SIMULATED_RUNNERS.some((r) => `${r.firstName}${r.lastName}`.length > 20));
  // Missing profile data.
  assert.ok(SIMULATED_RUNNERS.some((r) => !r.firstName && !r.lastName && !r.gender && r.birthYear === null));
  assert.ok(SIMULATED_RUNNERS.some((r) => !!r.firstName && !r.lastName && !r.gender && r.birthYear === null));
  assert.ok(SIMULATED_RUNNERS.some((r) => !r.firstName && !!r.lastName && r.birthYear === null));
  assert.ok(SIMULATED_RUNNERS.some((r) => r.gender === 'Other'));
  assert.ok(SIMULATED_RUNNERS.some((r) => r.gender === 'Female' && r.birthYear === null));
  // Hidden full name and young runner.
  assert.ok(SIMULATED_RUNNERS.some((r) => r.showFullName === false));
  assert.ok(SIMULATED_RUNNERS.some((r) => r.birthYear >= 2010));
});

test('seedSimulatedRunners upserts demo profiles and refuses real SIM accounts', async () => {
  const originalFind = usersRepo.findByNormalizedRunnerId;
  const originalUpsert = usersRepo.upsertSimulatedRunner;
  const saved = [];
  try {
    usersRepo.findByNormalizedRunnerId = async () => null;
    usersRepo.upsertSimulatedRunner = async (profile) => { saved.push(profile); return profile; };
    const result = await seedSimulatedRunners();
    assert.equal(result.runners, SIMULATED_RUNNERS.length);
    assert.equal(saved.length, SIMULATED_RUNNERS.length);
    assert.ok(saved.every((p) => p.simulated === true && p.normalizedRunnerId === p.runnerId.toLowerCase()));
    assert.ok(saved.every((p) => typeof p.passwordHash === 'string' && p.passwordHash.length > 20));
    assert.ok(saved.every((p) => ['Male', 'Female', 'Other', ''].includes(p.gender)));
    assert.ok(saved.every((p) => typeof p.showFullName === 'boolean'));
    assert.ok(saved.some((p) => p.showFullName === false));
    assert.ok(saved.some((p) => p.firstName === '' && p.lastName === '' && p.gender === '' && p.birthYear === null));

    usersRepo.findByNormalizedRunnerId = async () => ({ runnerId: 'SIM01', simulated: false });
    await assert.rejects(() => seedSimulatedRunners(), (err) => err.code === 'SIM_ID_CONFLICT');
  } finally {
    usersRepo.findByNormalizedRunnerId = originalFind;
    usersRepo.upsertSimulatedRunner = originalUpsert;
  }
});

test('simulated volunteers use the SIMV prefix and nextSaturdayIso returns a Saturday', () => {
  assert.equal(SIMULATED_VOLUNTEERS.length, 4);
  assert.ok(SIMULATED_VOLUNTEERS.every((v) => v.runnerId.startsWith('SIMV')));
  assert.equal(nextSaturdayIso(new Date('2026-12-20T10:00:00Z')), '2026-12-26');
  assert.equal(nextSaturdayIso(new Date('2026-12-26T10:00:00Z')), '2026-12-26');
});

test('seedSimulatedVolunteers creates simulated users, directory and roster entries', async () => {
  const original = {
    find: usersRepo.findByNormalizedRunnerId,
    upsert: usersRepo.upsertSimulatedRunner,
    dupVol: volunteerRepo.findDuplicate,
    createVol: volunteerRepo.create,
    dupRoster: volunteerRosterRepo.findDuplicate,
    createRoster: volunteerRosterRepo.create,
  };
  const savedUsers = []; const savedVol = []; const savedRoster = [];
  try {
    usersRepo.findByNormalizedRunnerId = async () => null;
    usersRepo.upsertSimulatedRunner = async (p) => { savedUsers.push(p); return p; };
    volunteerRepo.findDuplicate = async () => null;
    volunteerRepo.create = async (e) => { savedVol.push(e); return e; };
    volunteerRosterRepo.findDuplicate = async () => null;
    volunteerRosterRepo.create = async (e) => { savedRoster.push(e); return e; };

    const result = await seedSimulatedVolunteers({ courseSlug: 'test-course', date: '2026-12-26' });
    assert.equal(result.volunteers, 4);
    assert.equal(result.directory, 4);
    assert.equal(result.roster, 4);
    assert.equal(result.date, '2026-12-26');
    assert.ok(savedUsers.every((u) => u.simulated === true));
    assert.ok(savedVol.every((v) => v.simulated === true && v.courseSlug === 'test-course'));
    assert.ok(savedRoster.every((r) => r.simulated === true && r.date === '2026-12-26'));

    // Duplicates are skipped and nothing is created twice.
    savedVol.length = 0; savedRoster.length = 0;
    volunteerRepo.findDuplicate = async () => ({ _id: 'x' });
    volunteerRosterRepo.findDuplicate = async () => ({ _id: 'y' });
    const again = await seedSimulatedVolunteers({ courseSlug: 'test-course', date: '2026-12-26' });
    assert.equal(again.directory, 0);
    assert.equal(again.roster, 0);
    assert.equal(savedVol.length, 0);
    assert.equal(savedRoster.length, 0);

    usersRepo.findByNormalizedRunnerId = async () => ({ runnerId: 'SIMV01', simulated: false });
    await assert.rejects(() => seedSimulatedVolunteers({ courseSlug: 'test-course' }), (err) => err.code === 'SIM_ID_CONFLICT');
  } finally {
    usersRepo.findByNormalizedRunnerId = original.find;
    usersRepo.upsertSimulatedRunner = original.upsert;
    volunteerRepo.findDuplicate = original.dupVol;
    volunteerRepo.create = original.createVol;
    volunteerRosterRepo.findDuplicate = original.dupRoster;
    volunteerRosterRepo.create = original.createRoster;
  }
});

test('deleteSimulatedVolunteers removes simulated users, directory and roster only', async () => {
  const original = {
    users: usersRepo.deleteSimulatedVolunteerUsers,
    vol: volunteerRepo.deleteSimulated,
    roster: volunteerRosterRepo.deleteSimulated,
  };
  try {
    usersRepo.deleteSimulatedVolunteerUsers = async () => ({ deletedCount: 4 });
    volunteerRepo.deleteSimulated = async () => ({ deletedCount: 4 });
    volunteerRosterRepo.deleteSimulated = async () => ({ deletedCount: 4 });
    const result = await deleteSimulatedVolunteers();
    assert.deepEqual(result, { users: 4, directory: 4, roster: 4 });
  } finally {
    usersRepo.deleteSimulatedVolunteerUsers = original.users;
    volunteerRepo.deleteSimulated = original.vol;
    volunteerRosterRepo.deleteSimulated = original.roster;
  }
});

test('seedSimulatedCourse flags the course as simulated and names it automatically', async () => {
  const originalList = simulatedCoursesRepo.list;
  const originalCreate = simulatedCoursesRepo.create;
  try {
    simulatedCoursesRepo.list = async () => [];
    let created = null;
    simulatedCoursesRepo.create = async (entry) => { created = entry; return entry; };
    const first = await seedSimulatedCourse({ createdByRunnerId: 'ADMIN1' });
    assert.ok(/^sim-[a-f0-9]{6}$/.test(first.slug));
    assert.equal(first.name, 'Recorrido simulado 1');
    assert.equal(first.simulated, true);
    assert.equal(created.simulated, true);
    assert.equal(created.createdByRunnerId, 'ADMIN1');

    simulatedCoursesRepo.list = async () => [{ slug: 'a' }, { slug: 'b' }];
    const second = await seedSimulatedCourse({ name: 'Mi recorrido', distanceKm: 3 });
    assert.equal(second.name, 'Mi recorrido');
    assert.equal(second.distanceKm, 3);
  } finally {
    simulatedCoursesRepo.list = originalList;
    simulatedCoursesRepo.create = originalCreate;
  }
});

test('deleteSimulatedCourses deletes simulated courses and their simulated events', async () => {
  const original = {
    list: simulatedCoursesRepo.list,
    delAll: simulatedCoursesRepo.deleteAll,
    delEvents: eventsRepo.deleteSimulatedByCourse,
  };
  const deletedFor = [];
  try {
    simulatedCoursesRepo.list = async () => [{ slug: 'sim-aaa' }, { slug: 'sim-bbb' }];
    eventsRepo.deleteSimulatedByCourse = async (slug) => { deletedFor.push(slug); return { deletedCount: slug === 'sim-aaa' ? 1 : 0 }; };
    simulatedCoursesRepo.deleteAll = async () => ({ deletedCount: 2 });
    const result = await deleteSimulatedCourses();
    assert.deepEqual(result, { courses: 2, events: 1 });
    assert.deepEqual(deletedFor, ['sim-aaa', 'sim-bbb']);
  } finally {
    simulatedCoursesRepo.list = original.list;
    simulatedCoursesRepo.deleteAll = original.delAll;
    eventsRepo.deleteSimulatedByCourse = original.delEvents;
  }
});
