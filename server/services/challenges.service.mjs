/**
 * Challenge progress for a runner. Pure functions, no database access.
 * Each challenge returns { id, title, description, value, target, unit, percent, done }.
 */
const norm = (value) => String(value || '').trim().toLowerCase();
const unique = (list) => [...new Set(list.filter(Boolean))];

function makeChallenge(id, title, description, value, target, unit = '') {
  const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;
  const safeTarget = Number.isFinite(Number(target)) && Number(target) > 0 ? Number(target) : 1;
  const percent = Math.max(0, Math.min(100, Math.round((safeValue / safeTarget) * 100)));
  return { id, title, description, value: safeValue, target: safeTarget, unit, percent, done: safeValue >= safeTarget };
}

export function longestTouristStreak(history = []) {
  const ordered = [...history].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  let best = 0;
  let current = 0;
  let previous = '';
  for (const item of ordered) {
    const course = norm(item.courseSlug);
    if (!course) continue;
    current = course !== previous ? current + 1 : 1;
    previous = course;
    if (current > best) best = current;
  }
  return best;
}

export function buildChallenges({ history = [], volunteerEvents = [], totalRuns = 0 } = {}) {
  const runs = Array.isArray(history) ? history : [];
  const vols = Array.isArray(volunteerEvents) ? volunteerEvents : [];
  const runCourses = unique(runs.map((h) => norm(h.courseSlug)));
  const volCourses = unique(vols.map((v) => norm(v.courseSlug)));
  const volRoles = unique(vols.map((v) => String(v.role || 'Voluntario').trim()));
  const streak = longestTouristStreak(runs);
  const attempts = runs.length + vols.length;
  const ratio = attempts > 0 ? Math.round((vols.length / attempts) * 100) : 0;
  const runsCount = Math.max(Number(totalRuns) || 0, runs.length);

  return [
    makeChallenge('tourist', 'Turista', 'Corre en 2 recorridos distintos.', runCourses.length, 2),
    makeChallenge('tourist-streak', 'Racha turista', 'Corre en 3 recorridos distintos seguidos.', streak, 3),
    makeChallenge('volunteer-25', 'Voluntario', 'Haz de voluntario/a 25 veces.', vols.length, 25),
    makeChallenge('volunteer-roles', 'Voluntario todoterreno', 'Ayuda en 6 roles distintos.', volRoles.length, 6),
    makeChallenge('volunteer-ratio', 'Ratio voluntario', 'El 10 % o más de tus quedadas son como voluntario/a.', ratio, 10, '%'),
    makeChallenge('volunteer-tourist', 'Turista voluntario', 'Haz de voluntario/a en 3 recorridos distintos.', volCourses.length, 3),
    makeChallenge('regular', 'Asiduo', 'Completa 10 quedadas.', runsCount, 10),
  ];
}
