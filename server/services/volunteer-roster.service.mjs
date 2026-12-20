import { usersRepo } from '../repositories/users.repo.mjs';
import { DEFAULT_VOLUNTEER_ROLE, formatVolunteerRoles } from '../../web/js/volunteer-roles.js';

// Group roster assignments by date and resolve public display names.
// Assignments with a runnerId use the profile public name; other entries use their stored name.
export async function buildRosterDates(entries, { includeEmail = false } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const runnerIds = [...new Set(list
    .map((e) => String(e.normalizedRunnerId || e.runnerId || '').trim().toLowerCase())
    .filter(Boolean))];
  const userMap = new Map();
  if (runnerIds.length) {
    const projection = { runnerId: 1, firstName: 1, lastName: 1, showFullName: 1, ...(includeEmail ? { email: 1 } : {}) };
    const users = await usersRepo.findByNormalizedRunnerIds(runnerIds, projection).catch(() => []);
    for (const u of users || []) userMap.set(String(u.runnerId || '').toLowerCase(), u);
  }
  const byDate = new Map();
  for (const e of list) {
    const date = String(e.date || '');
    if (!date) continue;
    if (!byDate.has(date)) byDate.set(date, []);
    const rid = String(e.runnerId || '').trim();
    const u = rid ? userMap.get(rid.toLowerCase()) : null;
    const full = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
    const displayName = rid
      ? ((u?.showFullName && full) ? full : `@${rid}`)
      : String(e.name || DEFAULT_VOLUNTEER_ROLE).trim();
    const item = {
      id: String(e._id || e.id || ''),
      role: formatVolunteerRoles(e.role),
      runnerId: rid,
      displayName,
    };
    if (includeEmail) item.email = String(u?.email || '').trim();
    byDate.get(date).push(item);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, volunteers]) => ({ date, volunteers }));
}
