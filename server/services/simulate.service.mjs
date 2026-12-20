import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import { usersRepo } from '../repositories/users.repo.mjs';
import { volunteerRepo } from '../repositories/volunteer.repo.mjs';
import { volunteerRosterRepo } from '../repositories/volunteer-roster.repo.mjs';
import { simulatedCoursesRepo } from '../repositories/simulated-courses.repo.mjs';
import { eventsRepo } from '../repositories/events.repo.mjs';

export const SIMULATED_RUNNERS = [
  // Standard demo profiles with complete data and milestone base runs.
  { runnerId: 'SIM01', firstName: 'Ana', lastName: 'Simulada', club: 'Cirineos', gender: 'Female', birthYear: 1990, baseRuns: 9, basePbSeconds: 1050 },
  { runnerId: 'SIM02', firstName: 'Ben', lastName: 'Simulado', club: 'Ciudad Real Running', gender: 'Male', birthYear: 1985, baseRuns: 24, basePbSeconds: 1250 },
  { runnerId: 'SIM03', firstName: 'Carla', lastName: 'Simulada', club: 'Cirineos', gender: 'Female', birthYear: 1978, baseRuns: 49, basePbSeconds: 1290 },
  { runnerId: 'SIM04', firstName: 'Diego', lastName: 'Simulado', club: '', gender: 'Male', birthYear: 1995, baseRuns: 0, basePbSeconds: null },
  { runnerId: 'SIM05', firstName: 'Elena', lastName: 'Simulada', club: 'Atletismo Manchego', gender: 'Female', birthYear: 1970, baseRuns: 99, basePbSeconds: 1500 },
  { runnerId: 'SIM06', firstName: 'Fran', lastName: 'Simulado', club: '', gender: 'Male', birthYear: 2008, baseRuns: 249, basePbSeconds: 1550 },
  { runnerId: 'SIM07', firstName: 'Gloria', lastName: 'Simulada', club: 'Cirineos', gender: 'Female', birthYear: 1965, baseRuns: 499, basePbSeconds: 1700 },
  { runnerId: 'SIM08', firstName: 'Hugo', lastName: 'Simulado', club: 'Ciudad Real Running', gender: 'Male', birthYear: 2000, baseRuns: 0, basePbSeconds: null },
  // Edge cases: duplicate name, long/accented name, symbols and emoji, missing
  // name/gender/age, hidden name and a young runner.
  { runnerId: 'SIM09', firstName: 'Ana', lastName: 'Simulada', club: 'Cirineos', gender: 'Female', birthYear: 1990, baseRuns: 3, basePbSeconds: 1080 },
  { runnerId: 'SIM10', firstName: "María-José de la O'Connor", lastName: 'Fernández-Ñúñez Villanueva del Prado y Sierra', club: 'Club Ñandú', gender: 'Female', birthYear: 1982, baseRuns: 12, basePbSeconds: 1320 },
  { runnerId: 'SIM11', firstName: 'Runner 🌱 <Test>', lastName: 'A&B "Quotes" O\'Neil', club: '', gender: 'Other', birthYear: 1992, baseRuns: 1, basePbSeconds: null },
  { runnerId: 'SIM12', firstName: '', lastName: '', club: '', gender: '', birthYear: null, baseRuns: 0, basePbSeconds: null },
  { runnerId: 'SIM13', firstName: 'SoloNombre', lastName: '', club: '', gender: '', birthYear: null, baseRuns: 0, basePbSeconds: null },
  { runnerId: 'SIM14', firstName: '', lastName: 'SoloApellido', club: '', gender: 'Female', birthYear: null, baseRuns: 2, basePbSeconds: null },
  { runnerId: 'SIM15', firstName: 'Privado', lastName: 'Simulado', showFullName: false, club: 'Cirineos', gender: 'Male', birthYear: 1988, baseRuns: 5, basePbSeconds: 1200 },
  { runnerId: 'SIM16', firstName: 'Peque', lastName: 'Simulado', club: '', gender: 'Male', birthYear: 2018, baseRuns: 0, basePbSeconds: null },
];

// Volunteer simulation IDs use the SIMV prefix so the admin QR simulator can
// pick simulated volunteers and so deletion can target them safely.
export const SIMULATED_VOLUNTEERS = [
  { runnerId: 'SIMV01', firstName: 'Vera', lastName: 'Simulada', role: 'Cronometrador' },
  { runnerId: 'SIMV02', firstName: 'Víctor', lastName: 'Simulado', role: 'Meta' },
  { runnerId: 'SIMV03', firstName: 'Nora', lastName: 'Simulada', role: 'Voluntario' },
  { runnerId: 'SIMV04', firstName: 'Mateo', lastName: 'Simulado', role: 'Voluntario' },
];

export function nextSaturdayIso(from = new Date()) {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const diff = (6 - d.getUTCDay() + 7) % 7;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export async function seedSimulatedRunners() {
  for (const profile of SIMULATED_RUNNERS) {
    const existing = await usersRepo.findByNormalizedRunnerId(profile.runnerId.toLowerCase());
    if (existing && !existing.simulated) {
      const err = new Error('SIM_ID_CONFLICT');
      err.code = 'SIM_ID_CONFLICT';
      throw err;
    }
  }
  const passwordHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
  for (const profile of SIMULATED_RUNNERS) {
    await usersRepo.upsertSimulatedRunner({
      runnerId: profile.runnerId,
      normalizedRunnerId: profile.runnerId.toLowerCase(),
      passwordHash,
      firstName: profile.firstName,
      lastName: profile.lastName,
      showFullName: profile.showFullName !== false,
      club: profile.club,
      gender: profile.gender,
      birthYear: profile.birthYear,
      simulated: true,
      simulatedBaseRuns: profile.baseRuns,
      simulatedBasePbSeconds: profile.basePbSeconds,
    });
  }
  return { runners: SIMULATED_RUNNERS.length };
}

export async function seedSimulatedVolunteers({ courseSlug = 'ciudad-real-playa-park', date = '' } = {}) {
  const slug = String(courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
  const rosterDate = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date) : nextSaturdayIso();
  for (const profile of SIMULATED_VOLUNTEERS) {
    const existing = await usersRepo.findByNormalizedRunnerId(profile.runnerId.toLowerCase());
    if (existing && !existing.simulated) {
      const err = new Error('SIM_ID_CONFLICT');
      err.code = 'SIM_ID_CONFLICT';
      throw err;
    }
  }
  const passwordHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
  let directory = 0;
  let roster = 0;
  for (const profile of SIMULATED_VOLUNTEERS) {
    const normalizedRunnerId = profile.runnerId.toLowerCase();
    await usersRepo.upsertSimulatedRunner({
      runnerId: profile.runnerId,
      normalizedRunnerId,
      passwordHash,
      firstName: profile.firstName,
      lastName: profile.lastName,
      showFullName: true,
      club: '',
      gender: '',
      birthYear: null,
      simulated: true,
      simulatedBaseRuns: 0,
      simulatedBasePbSeconds: null,
    });
    const duplicateVolunteer = await volunteerRepo.findDuplicate({ courseSlug: slug, normalizedRunnerId, normalizedName: '' });
    if (!duplicateVolunteer) {
      await volunteerRepo.create({
        courseSlug: slug,
        runnerId: profile.runnerId,
        normalizedRunnerId,
        name: '',
        normalizedName: '',
        defaultRole: profile.role,
        simulated: true,
        createdByRunnerId: 'simulated',
      });
      directory += 1;
    }
    const duplicateRoster = await volunteerRosterRepo.findDuplicate({ courseSlug: slug, date: rosterDate, role: profile.role, normalizedRunnerId, name: '' });
    if (!duplicateRoster) {
      await volunteerRosterRepo.create({
        courseSlug: slug,
        date: rosterDate,
        role: profile.role,
        runnerId: profile.runnerId,
        normalizedRunnerId,
        name: '',
        simulated: true,
        createdByRunnerId: 'simulated',
      });
      roster += 1;
    }
  }
  return { volunteers: SIMULATED_VOLUNTEERS.length, directory, roster, date: rosterDate, courseSlug: slug };
}

export async function deleteSimulatedVolunteers() {
  const [users, directory, roster] = await Promise.all([
    usersRepo.deleteSimulatedVolunteerUsers(),
    volunteerRepo.deleteSimulated(),
    volunteerRosterRepo.deleteSimulated(),
  ]);
  return {
    users: Number(users?.deletedCount || 0),
    directory: Number(directory?.deletedCount || 0),
    roster: Number(roster?.deletedCount || 0),
  };
}

export async function seedSimulatedCourse({ name = '', distanceKm = 5, createdByRunnerId = '' } = {}) {
  const existing = await simulatedCoursesRepo.list();
  const cleanName = String(name || '').trim().slice(0, 120) || `Recorrido simulado ${existing.length + 1}`;
  const slug = `sim-${crypto.randomBytes(3).toString('hex')}`;
  const doc = await simulatedCoursesRepo.create({
    slug,
    name: cleanName,
    distanceKm: Number(distanceKm) > 0 ? Number(distanceKm) : 5,
    simulated: true,
    createdByRunnerId: String(createdByRunnerId || ''),
  });
  return { slug, name: cleanName, distanceKm: Number(distanceKm) > 0 ? Number(distanceKm) : 5, simulated: true };
}

export async function isSimulatedCourse(slug) {
  const doc = await simulatedCoursesRepo.findBySlug(slug).catch(() => null);
  return !!doc;
}

export async function deleteSimulatedCourses() {
  const courses = await simulatedCoursesRepo.list();
  let events = 0;
  for (const course of courses) {
    const res = await eventsRepo.deleteSimulatedByCourse(course.slug).catch(() => null);
    events += Number(res?.deletedCount || 0);
  }
  const deleted = await simulatedCoursesRepo.deleteAll();
  return { courses: Number(deleted?.deletedCount || 0), events };
}
