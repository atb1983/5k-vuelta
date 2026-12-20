/**
 * Challenge progress for a runner. Pure functions, no database access.
 * Each challenge returns { id, title, description, value, target, unit, percent, done }.
 */
import { formatVolunteerRoles } from '../../web/js/volunteer-roles.js';

const norm = (value) => String(value || '').trim().toLowerCase();
const unique = (list) => [...new Set(list.filter(Boolean))];

function makeChallenge(id, title, description, value, target, unit = '') {
  const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;
  const safeTarget = Number.isFinite(Number(target)) && Number(target) > 0 ? Number(target) : 1;
  const percent = Math.max(0, Math.min(100, Math.round((safeValue / safeTarget) * 100)));
  return { id, title, description, value: safeValue, target: safeTarget, unit, percent, done: safeValue >= safeTarget };
}

function monthDay(item) {
  const t = new Date(item?.date).getTime();
  if (!Number.isFinite(t)) return 0;
  const d = new Date(t);
  return (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}

function inSeason(item, start, end, wrap = false) {
  const md = monthDay(item);
  if (!md) return false;
  return wrap ? (md >= start || md <= end) : (md >= start && md <= end);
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
  const volRoles = unique(vols.map((v) => formatVolunteerRoles(v.role)));
  const streak = longestTouristStreak(runs);
  const attempts = runs.length + vols.length;
  const ratio = attempts > 0 ? Math.round((vols.length / attempts) * 100) : 0;
  const runsCount = Math.max(Number(totalRuns) || 0, runs.length);
  const prCount = runs.filter((h) => h.isPB || h.isEventPB).length;
  const easyPaceCount = runs.filter((h) => Number(h.paceSecondsPerKm) >= 420).length;
  const sub30 = runs.some((h) => Number(h.timeSeconds) > 0 && Number(h.timeSeconds) < 1800) ? 1 : 0;
  const halloween = runs.filter((h) => inSeason(h, 1025, 1102)).length;
  const christmas = runs.filter((h) => inSeason(h, 1215, 107, true)).length;
  const summer = runs.filter((h) => inSeason(h, 621, 922)).length;

  return [
    makeChallenge('tourist', 'Turista', 'Corre en 2 recorridos distintos.', runCourses.length, 2),
    makeChallenge('tourist-streak', 'Racha turista', 'Corre en 3 recorridos distintos seguidos.', streak, 3),
    makeChallenge('regular', 'Asiduo', 'Completa 10 quedadas.', runsCount, 10),
    makeChallenge('constant', 'Constante', 'Completa 5 quedadas.', runsCount, 5),
    makeChallenge('pr-hunter', 'Cazador de PRs', 'Consigue 3 mejores marcas personales (PR).', prCount, 3),
    makeChallenge('easy-pace', 'Ritmo fácil', 'Completa 3 quedadas a 7:00/km o más lento.', easyPaceCount, 3),
    makeChallenge('sub-30', 'Sub 30', 'Completa un 5K en menos de 30 minutos.', sub30, 1),
    makeChallenge('halloween', 'Halloween', 'Corre una quedada entre el 25 de octubre y el 2 de noviembre.', halloween, 1),
    makeChallenge('christmas', 'Navidad', 'Corre una quedada entre el 15 de diciembre y el 7 de enero.', christmas, 1),
    makeChallenge('summer', 'Verano verde', 'Completa 3 quedadas entre el 21 de junio y el 22 de septiembre.', summer, 3),
    makeChallenge('volunteer-25', 'Voluntario', 'Haz de voluntario/a 25 veces.', vols.length, 25),
    makeChallenge('volunteer-roles', 'Voluntario todoterreno', 'Ayuda en 6 roles distintos.', volRoles.length, 6),
    makeChallenge('volunteer-ratio', 'Ratio voluntario', 'El 10 % o más de tus quedadas son como voluntario/a.', ratio, 10, '%'),
    makeChallenge('volunteer-tourist', 'Turista voluntario', 'Haz de voluntario/a en 3 recorridos distintos.', volCourses.length, 3),
  ];
}
