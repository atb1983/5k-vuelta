import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOLUNTEER_ROLES,
  DEFAULT_VOLUNTEER_ROLE,
  parseVolunteerRoles,
  formatVolunteerRoles,
  normalizeVolunteerRole,
  volunteerRoleShort,
} from './volunteer-roles.js';

test('volunteer roles canonical list includes default and legacy names', () => {
  assert.equal(DEFAULT_VOLUNTEER_ROLE, 'Voluntario');
  assert.ok(VOLUNTEER_ROLES.includes('Cronometrador'));
  assert.ok(VOLUNTEER_ROLES.includes('Escáner'));
  assert.ok(VOLUNTEER_ROLES.includes('Meta'));
  assert.ok(VOLUNTEER_ROLES.includes('Marcador de ritmo'));
});

test('parseVolunteerRoles accepts arrays, comma and slash strings and aliases', () => {
  assert.deepEqual(parseVolunteerRoles('Escáner, Meta'), ['Escáner', 'Meta']);
  assert.deepEqual(parseVolunteerRoles(['voluntario', 'cronometraje']), ['Voluntario', 'Cronometrador']);
  assert.deepEqual(parseVolunteerRoles('Escaneo QR / Meta / llegadas'), ['Escáner', 'Meta']);
  assert.deepEqual(parseVolunteerRoles(''), ['Voluntario']);
  assert.deepEqual(parseVolunteerRoles('Rol antiguo'), ['Rol antiguo']);
});

test('formatVolunteerRoles and normalizeVolunteerRole', () => {
  assert.equal(formatVolunteerRoles(['Meta', 'Escáner']), 'Meta / Escáner');
  assert.equal(normalizeVolunteerRole('logistica'), 'Logística');
  assert.equal(normalizeVolunteerRole('Director de carrera'), 'Director de carrera');
  assert.equal(volunteerRoleShort('Cronometrador / Escáner'), 'Crono · Escáner');
  assert.equal(normalizeVolunteerRole('liebre'), 'Marcador de ritmo');
  assert.equal(formatVolunteerRoles(['Pacer', 'Meta']), 'Marcador de ritmo / Meta');
});
