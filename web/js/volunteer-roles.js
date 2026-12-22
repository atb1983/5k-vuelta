// Canonical volunteer roles. This is the single source of truth for both
// the browser UI and the server (schemas, routes, services).
export const VOLUNTEER_ROLES = Object.freeze([
  'Voluntario',
  'Cronometrador',
  'Escáner',
  'Meta',
  'Director de carrera',
  'Revisión del recorrido',
  'Logística',
  'Marcador de ritmo',
].sort((a, b) => a.localeCompare(b, 'es')));

export const DEFAULT_VOLUNTEER_ROLE = 'Voluntario';

export const VOLUNTEER_ROLE_SHORT = Object.freeze({
  'Voluntario': 'Vol.',
  'Cronometrador': 'Crono',
  'Escáner': 'Escáner',
  'Meta': 'Meta',
  'Director de carrera': 'Director',
  'Revisión del recorrido': 'Recorrido',
  'Logística': 'Logística',
  'Marcador de ritmo': 'Marcador',
});

// Legacy or display labels mapped to canonical role names.
const VOLUNTEER_ROLE_ALIASES = Object.freeze({
  'cronometraje': 'Cronometrador',
  'crono': 'Cronometrador',
  'escaneo qr': 'Escáner',
  'escáner qr': 'Escáner',
  'meta / llegadas': 'Meta',
  'meta/llegadas': 'Meta',
  'meta llegadas': 'Meta',
  'llegadas': 'Meta',
  'director': 'Director de carrera',
  'revision del recorrido': 'Revisión del recorrido',
  'logistica': 'Logística',
  'liebre': 'Marcador de ritmo',
  'pacers': 'Marcador de ritmo',
  'pacer': 'Marcador de ritmo',
  'Pacer': 'Marcador de ritmo',
});

const CANONICAL_BY_LOWER = new Map(VOLUNTEER_ROLES.map((r) => [r.toLowerCase(), r]));

export function normalizeVolunteerRole(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  return CANONICAL_BY_LOWER.get(lower) || VOLUNTEER_ROLE_ALIASES[lower] || raw;
}

export function isVolunteerRole(value) {
  return VOLUNTEER_ROLES.includes(normalizeVolunteerRole(value));
}

export function parseVolunteerRoles(value) {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(/[\/,]/);
  const out = [];
  for (const item of raw) {
    const role = normalizeVolunteerRole(item);
    if (role && !out.includes(role)) out.push(role);
  }
  return out.length ? out : [DEFAULT_VOLUNTEER_ROLE];
}

export function formatVolunteerRoles(value) {
  return parseVolunteerRoles(value).join(' / ');
}

export function volunteerRoleShort(value) {
  const parts = parseVolunteerRoles(value);
  return parts.map((p) => VOLUNTEER_ROLE_SHORT[p] || p).join(' · ');
}
