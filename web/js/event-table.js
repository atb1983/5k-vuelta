// Pure helpers for the event results table (search, sort, live updates).
export function filterAndSortFinishers(finishers, { query = '', sort = 'position', dir = '' } = {}) {
  const list = Array.isArray(finishers) ? finishers.slice() : [];
  const q = String(query || '').trim().toLowerCase();
  const filtered = q
    ? list.filter((f) => [f.displayName, f.runnerId, f.club]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)))
    : list;

  const byPosition = (a, b) => (Number(a.position) || 0) - (Number(b.position) || 0);
  const text = (v) => String(v || '').toLowerCase();
  const byText = (key) => (a, b) => text(a[key]).localeCompare(text(b[key]), 'es') || byPosition(a, b);
  const comparators = {
    position: byPosition,
    name: (a, b) => text(a.displayName).localeCompare(text(b.displayName), 'es') || byPosition(a, b),
    gender: (a, b) => text(a.gender).localeCompare(text(b.gender), 'es') || (Number(a.genderPosition) || 0) - (Number(b.genderPosition) || 0) || byPosition(a, b),
    ageGroup: (a, b) => text(a.ageGroup).localeCompare(text(b.ageGroup), 'es') || (Number(a.ageGrade) || 0) - (Number(b.ageGrade) || 0) || byPosition(a, b),
    club: byText('club'),
    time: (a, b) => (Number(a.timeSeconds) || 0) - (Number(b.timeSeconds) || 0) || byPosition(a, b),
    ageGrade: (a, b) => (Number(a.ageGrade) || 0) - (Number(b.ageGrade) || 0) || byPosition(a, b),
    genderPosition: (a, b) => (Number(a.genderPosition) || 0) - (Number(b.genderPosition) || 0) || byPosition(a, b),
  };
  const key = Object.prototype.hasOwnProperty.call(comparators, sort) ? sort : 'position';
  const defaultDir = (key === 'ageGrade') ? 'desc' : 'asc';
  const direction = dir === 'asc' || dir === 'desc' ? dir : defaultDir;
  const cmp = comparators[key] || byPosition;
  const sorted = filtered.sort(cmp);
  return direction === 'desc' ? sorted.reverse() : sorted;
}
