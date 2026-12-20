import { buildChallenges } from './challenges.service.mjs';
import { milestone, nextMilestone, volunteerMilestone, nextVolunteerMilestone } from './stats.service.mjs';
import { formatVolunteerRoles } from '../../web/js/volunteer-roles.js';

function courseNameMap(courses = []) {
  const map = new Map();
  for (const c of courses || []) {
    const slug = String(c?.slug || c?.id || '').trim().toLowerCase();
    const name = String(c?.name || c?.locationName || '').trim();
    if (slug && name) map.set(slug, name);
  }
  return map;
}

/**
 * Build public profile, activity history (with pace and per-course event PB),
 * volunteer history, milestone progress and challenges for one runner.
 */
export function buildRunnerStats({ user, events = [], volunteerEvents = [], courses = [] } = {}) {
  if (!user) return null;
  const names = courseNameMap(courses);
  const userId = String(user._id || user.id || '');
  const runnerIdNorm = String(user.runnerId || '').trim().toLowerCase();

  const historyRaw = (events || []).map((ev) => {
    const f = (ev.finishers || []).find((x) => String(x.user) === userId);
    if (!f) return null;
    const slug = String(ev.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase();
    const distanceKm = Number(ev.distanceKm) > 0 ? Number(ev.distanceKm) : 5;
    const timeSeconds = typeof f.timeSeconds === 'number' ? f.timeSeconds : null;
    const pace = Number(f.paceSecondsPerKm) > 0
      ? Number(f.paceSecondsPerKm)
      : (timeSeconds != null && timeSeconds > 0 ? Math.max(1, Math.round(timeSeconds / distanceKm)) : null);
    return {
      editionNumber: ev.editionNumber,
      date: ev.date,
      courseSlug: slug,
      locationName: names.get(slug) || ev.locationName || 'Recorrido',
      position: f.position ?? null,
      timeSeconds,
      paceSecondsPerKm: pace,
      ageGroup: f.ageGroupSnapshot || '',
      ageGrade: f.ageGrade ?? null,
      isPB: !!f.isPB,
      isFirstTimer: !!f.isFirstTimer || Number(f.userTotalRunsAtEvent) === 1,
    };
  }).filter(Boolean);

  // Best time per course = "event PB" for that location.
  const bestByCourse = new Map();
  for (const h of historyRaw) {
    if (h.timeSeconds == null || !h.courseSlug) continue;
    const cur = bestByCourse.get(h.courseSlug);
    if (cur == null || h.timeSeconds < cur) bestByCourse.set(h.courseSlug, h.timeSeconds);
  }
  const history = historyRaw
    .map((h) => ({
      ...h,
      isEventPB: h.timeSeconds != null && bestByCourse.get(h.courseSlug) === h.timeSeconds,
    }))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const volunteerHistory = [];
  for (const ev of volunteerEvents || []) {
    const slug = String(ev.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase();
    for (const v of ev.volunteers || []) {
      if (String(v?.runnerId || '').trim().toLowerCase() !== runnerIdNorm) continue;
      volunteerHistory.push({
        editionNumber: ev.editionNumber,
        date: ev.date,
        courseSlug: slug,
        locationName: names.get(slug) || ev.locationName || 'Recorrido',
        role: formatVolunteerRoles(v?.role),
      });
    }
  }
  volunteerHistory.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Milestones count every course: stored aggregate and public history are combined.
  const totalRuns = Math.max(Number(user.totalRuns || 0), history.length);
  const nextRun = nextMilestone(totalRuns);
  const volunteerCount = Math.max(Number(user.volunteerCount || 0), volunteerHistory.length);
  const volunteerRoles = Array.isArray(user.volunteerRoles) && user.volunteerRoles.length
    ? user.volunteerRoles
    : uniqueList(volunteerHistory.map((v) => v.role));
  const nextVol = nextVolunteerMilestone(volunteerCount);

  const fastest = history
    .filter((h) => h.timeSeconds != null)
    .sort((a, b) => a.timeSeconds - b.timeSeconds)[0] || null;
  const uniqueCourses = uniqueList(history.map((h) => h.courseSlug));

  const challenges = buildChallenges({
    history,
    volunteerEvents: volunteerHistory,
    totalRuns,
  });

  const runner = {
    runnerId: user.runnerId,
    displayName: displayNameFor(user),
    club: user.club || '',
    totalRuns,
    pbSeconds: user.pbSeconds ?? (fastest ? fastest.timeSeconds : null),
    pbEventNumber: user.pbEventNumber ?? null,
    pbCourseSlug: fastest?.courseSlug || '',
    pbCourseName: fastest?.locationName || '',
    bestPosition: user.bestPosition ?? null,
    bestAgeGrade: user.bestAgeGrade ?? null,
    milestone: milestone(totalRuns),
    nextMilestone: nextRun,
    runsUntilNextMilestone: nextRun ? nextRun - totalRuns : 0,
    totalLocations: uniqueCourses.length,
    volunteerCount,
    volunteerRoles,
    volunteerLocations: uniqueList(volunteerHistory.map((v) => v.courseSlug)).length,
    volunteerMilestone: volunteerMilestone(volunteerCount),
    volunteerNextMilestone: nextVol,
    volunteerUntilNextMilestone: nextVol ? nextVol - volunteerCount : 0,
  };

  return {
    runner,
    history,
    volunteerHistory,
    challenges,
    latest: history[0] || null,
  };
}

function uniqueList(list) {
  return [...new Set(list.filter(Boolean))];
}

function displayNameFor(u) {
  const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim();
  return (u.showFullName && fullName) ? fullName : `@${u.runnerId}`;
}
