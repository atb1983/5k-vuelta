import { eventsRepo } from '../repositories/events.repo.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';
import { ageGroup, ageGradePercent, computePb, isFirstTimer } from './stats.service.mjs';
import { formatVolunteerRoles } from '../../web/js/volunteer-roles.js';

function pacePerKm(timeSeconds, distanceKm) {
  const d = Number(distanceKm) || 5;
  const time = Number(timeSeconds) || 0;
  if (!(d > 0) || !(time > 0)) return 0;
  return Math.max(1, Math.round(time / d));
}

function safeName(user) {
  const full = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  if (user?.showFullName && full) return full;
  return user?.runnerId ? `@${user.runnerId}` : 'Unknown';
}

export function recalcStatsFromEvents({ events, users }) {
  const byId = new Map(users.map((u) => [String(u._id || u.id), u]));
  const byNorm = new Map(users.map((u) => [String(u.normalizedRunnerId || u.runnerId || '').toLowerCase(), u]));

  for (const u of users) {
    u.totalRuns = Number(u.simulatedBaseRuns || 0);
    u.pbSeconds = typeof u.simulatedBasePbSeconds === 'number' ? u.simulatedBasePbSeconds : null;
    u.pbEventNumber = null;
    u.bestPosition = null;
    u.bestAgeGrade = null;
    u.volunteerCount = 0;
    u.volunteerRoles = [];
    u.volunteerCourses = [];
  }

  const sorted = [...events].sort((a, b) => {
    const da = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (da !== 0) return da;
    return Number(a.editionNumber || 0) - Number(b.editionNumber || 0);
  });

  for (const ev of sorted) {
    // Per-runner volunteer credit: one count per event per runner.
    const volunteerSeen = new Set();
    const courseSlug = String(ev.courseSlug || 'ciudad-real-playa-park').toLowerCase();
    for (const v of ev.volunteers || []) {
      const rid = String(v?.runnerId || '').trim().toLowerCase();
      if (!rid || volunteerSeen.has(rid)) continue;
      const vu = byNorm.get(rid);
      if (!vu) continue;
      volunteerSeen.add(rid);
      const role = formatVolunteerRoles(v?.role);
      vu.volunteerCount = Number(vu.volunteerCount || 0) + 1;
      if (!Array.isArray(vu.volunteerRoles)) vu.volunteerRoles = [];
      if (!vu.volunteerRoles.includes(role)) vu.volunteerRoles.push(role);
      if (!Array.isArray(vu.volunteerCourses)) vu.volunteerCourses = [];
      if (!vu.volunteerCourses.includes(courseSlug)) vu.volunteerCourses.push(courseSlug);
    }
    // Published events keep their snapshots. Corrected events were edited by an
    // admin, so recompute their derived stats and runner snapshots.
    const frozen = ev.status === 'published';
    const genderTotals = {};
    for (const f of ev.finishers || []) {
      const g = f.genderSnapshot || (f.user ? byId.get(String(f.user))?.gender : '') || '';
      if (g) genderTotals[g] = (genderTotals[g] || 0) + 1;
    }
    const genderSeen = {};
    for (const f of ev.finishers || []) {
      const u = f.user ? byId.get(String(f.user)) : null;
      const gender = frozen ? (f.genderSnapshot || u?.gender || '') : (u?.gender || f.genderSnapshot || '');
      if (!frozen) f.genderSnapshot = gender;
      else if (!f.genderSnapshot && gender) f.genderSnapshot = gender;
      if (gender) {
        genderSeen[gender] = (genderSeen[gender] || 0) + 1;
        f.genderPosition = genderSeen[gender];
        f.genderTotal = genderTotals[gender] || genderSeen[gender];
      } else {
        f.genderPosition = null;
        f.genderTotal = null;
      }
      const computedAgeGroup = u ? ageGroup(gender, u.birthYear, ev.date, ev.timezone) : '';
      if (!frozen) f.ageGroupSnapshot = computedAgeGroup || (f.ageGroupSnapshot || '');
      else if (!f.ageGroupSnapshot && computedAgeGroup) f.ageGroupSnapshot = computedAgeGroup;
      const computedAgeGrade = u ? ageGradePercent(gender, u.birthYear, ev.date, f.timeSeconds, ev.timezone) : null;
      const storedAgeGrade = (typeof f.ageGrade === 'number' && Number.isFinite(f.ageGrade) && f.ageGrade > 0 && f.ageGrade <= 150) ? f.ageGrade : null;
      f.ageGrade = (!frozen && u) ? computedAgeGrade : (storedAgeGrade ?? computedAgeGrade);
      if (!frozen) f.clubSnapshot = u?.club || '';
      else if (!f.clubSnapshot && u?.club) f.clubSnapshot = u.club;
      f.paceSecondsPerKm = pacePerKm(f.timeSeconds, ev.distanceKm || 5);
      if (u) {
        const totalRunsBefore = Number(u.totalRuns || 0);
        const pb = computePb(totalRunsBefore, u.pbSeconds ?? null, f.timeSeconds);
        const totalRunsAtEvent = totalRunsBefore + 1;
        if (!frozen) {
          f.isFirstTimer = isFirstTimer(totalRunsBefore);
          f.isPB = !!pb.isPB;
          f.userCurrentPBSeconds = pb.newPbSeconds;
          f.userTotalRunsAtEvent = totalRunsAtEvent;
          f.displayNameSnapshot = safeName(u);
          f.runnerIdSnapshot = u.runnerId;
        } else {
          // Published events keep their snapshots. Events saved by sync have
          // placeholder flags and userTotalRunsAtEvent = 0, so compute their
          // stats once instead of keeping the placeholder false values.
          if (!Number(f.userTotalRunsAtEvent)) {
            f.isFirstTimer = isFirstTimer(totalRunsBefore);
            f.isPB = !!pb.isPB;
            f.userCurrentPBSeconds = pb.newPbSeconds;
            f.userTotalRunsAtEvent = totalRunsAtEvent;
          } else {
            if (typeof f.isFirstTimer !== 'boolean') f.isFirstTimer = isFirstTimer(totalRunsBefore);
            if (typeof f.isPB !== 'boolean') f.isPB = !!pb.isPB;
            if (f.userCurrentPBSeconds == null && pb.newPbSeconds != null) f.userCurrentPBSeconds = pb.newPbSeconds;
          }
          if (!f.displayNameSnapshot) f.displayNameSnapshot = safeName(u);
          if (!f.runnerIdSnapshot) f.runnerIdSnapshot = u.runnerId;
        }
        u.totalRuns = totalRunsAtEvent;
        if (typeof pb.newPbSeconds === 'number') u.pbSeconds = pb.newPbSeconds;
        if (f.isPB || f.isFirstTimer) u.pbEventNumber = ev.editionNumber;
        if (typeof f.position === 'number' && (u.bestPosition == null || f.position < u.bestPosition)) u.bestPosition = f.position;
        if (typeof f.ageGrade === 'number' && (u.bestAgeGrade == null || f.ageGrade > u.bestAgeGrade)) u.bestAgeGrade = f.ageGrade;
      } else if (!frozen) {
        f.isFirstTimer = false;
        f.isPB = false;
        f.userCurrentPBSeconds = null;
        f.userTotalRunsAtEvent = 0;
      }
    }
  }

  return { events: sorted, users };
}

export async function recalcAllStats() {
  // No course filter: milestones and user totals combine events from every course.
  const events = await eventsRepo.findAllForRecalc();
  const users = await usersRepo.findAllForRecalc();
  recalcStatsFromEvents({ events, users });
  for (const ev of events) {
    ev.markModified('finishers');
    await eventsRepo.saveEvent(ev);
  }
  for (const u of users) {
    await usersRepo.saveUser(u);
  }
  return { events: events.length, users: users.length };
}
