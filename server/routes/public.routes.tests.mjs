import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerDto } from './public.routes.mjs';

test('runnerDto exposes only public fields and hides PII/secrets', () => {
  const dto = runnerDto({
    runnerId: 'A1',
    firstName: 'Ana',
    lastName: 'Uno',
    showFullName: true,
    club: 'Club Verde',
    totalRuns: 3,
    pbSeconds: 1200,
    pbEventNumber: 2,
    bestPosition: 1,
    bestAgeGrade: 75.5,
    email: 'secret@example.com',
    passwordHash: 'hash',
    birthYear: 1990,
    resetPasswordTokenHash: 'reset',
    sessionVersion: 4,
  });
  assert.equal(dto.displayName, 'Ana Uno');
  assert.equal(dto.club, 'Club Verde');
  assert.equal(dto.email, undefined);
  assert.equal(dto.passwordHash, undefined);
  assert.equal(dto.birthYear, undefined);
  assert.equal(dto.resetPasswordTokenHash, undefined);
  assert.equal(dto.sessionVersion, undefined);
});

test('runnerDto uses @runnerId when full name is private and exposes milestones', () => {
  const dto = runnerDto({ runnerId: 'B2', firstName: 'Ben', lastName: 'Dos', showFullName: false, totalRuns: 25 });
  assert.equal(dto.displayName, '@B2');
  assert.equal(dto.milestone, 25);
  assert.equal(dto.nextMilestone, 50);
});
