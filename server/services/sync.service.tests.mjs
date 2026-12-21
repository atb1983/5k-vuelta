import test from 'node:test';
import assert from 'node:assert/strict';
import { draftFingerprint, assertUniqueFinishers, buildFinisherDocs, syncEventDraft } from './sync.service.mjs';
import { eventsRepo } from '../repositories/events.repo.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';
import { FiveKVerdeAuditLog } from '../models/FiveKVerdeAuditLog.mjs';

test('draftFingerprint is stable for same payload and changes with content', () => {
  const payload = {
    draftId: 'd1',
    editionNumber: 4,
    date: '2026-06-13T08:00:00.000Z',
    finishers: [
      { position: 2, runnerId: 'B2', timeSeconds: 1300 },
      { position: 1, runnerId: 'A1', timeSeconds: 1200 },
    ],
  };
  const reordered = { ...payload, finishers: [...payload.finishers].reverse() };
  assert.equal(draftFingerprint(payload), draftFingerprint(reordered));
  const changed = { ...payload, finishers: [{ ...payload.finishers[1], timeSeconds: 1201 }, payload.finishers[0]] };
  assert.notEqual(draftFingerprint(payload), draftFingerprint(changed));
});

test('assertUniqueFinishers rejects duplicate positions and runners', () => {
  assert.deepEqual(assertUniqueFinishers([{ position: 1, runnerId: 'A1' }, { position: 2, runnerId: 'B2' }]), ['a1', 'b2']);
  assert.throws(() => assertUniqueFinishers([{ position: 1 }, { position: 1 }]), /DUPLICATE_POSITION/);
  assert.throws(() => assertUniqueFinishers([{ position: 1, runnerId: 'A1' }, { position: 2, runnerId: 'A1' }]), /DUPLICATE_RUNNER/);
});

test('syncEventDraft keeps volunteer edits pending; admin sync corrects published events', async () => {
  const original = {
    findEvent: eventsRepo.findByEditionNumber, findLean: eventsRepo.findByEditionNumberLean,
    findAllEvents: eventsRepo.findAllForRecalc, saveEvent: eventsRepo.saveEvent,
    findUsers: usersRepo.findByNormalizedRunnerIds, findAllUsers: usersRepo.findAllForRecalc,
    saveUser: usersRepo.saveUser, createAudit: FiveKVerdeAuditLog.create,
  };
  const existing = {
    editionNumber: 12, draftId: 'old-draft', draftFingerprint: 'old-fp', date: new Date('2026-05-01T08:00:00Z'),
    locationName: 'Old', distanceKm: 5, finishers: [], status: 'published',
    markModified() {}, toObject() { return { ...this }; },
  };
  const auditEntries = [];
  const payload = {
    draftId: 'new-draft', editionNumber: 12, date: '2026-05-02T08:00:00Z', locationName: 'Ciudad Real - Playa Park',
    distanceKm: 5, notes: 'updated', finishers: [{ position: 1, runnerId: 'SIM01', timeSeconds: 1200 }],
  };
  try {
    eventsRepo.findByEditionNumber = async () => existing;
    eventsRepo.findByEditionNumberLean = async () => existing;
    eventsRepo.findAllForRecalc = async () => [existing];
    eventsRepo.findAnyByDateRange = async () => null;
    eventsRepo.saveEvent = async () => {};
    usersRepo.findByNormalizedRunnerIds = async () => [];
    usersRepo.findAllForRecalc = async () => [];
    usersRepo.saveUser = async () => {};
    FiveKVerdeAuditLog.create = async (entry) => { auditEntries.push(entry); return entry; };

    await assert.rejects(() => syncEventDraft(payload, { scope: 'volunteer', runnerId: 'V1' }), (err) => err.code === 'EDITION_CONFLICT');
    const result = await syncEventDraft(payload, { scope: 'admin', runnerId: 'A1' });
    assert.equal(result.corrected, true);
    assert.equal(result.pendingReview, false);
    assert.equal(existing.status, 'corrected');
    assert.equal(existing.locationName, 'Ciudad Real - Playa Park');
    assert.equal(existing.finishers.length, 1);
    assert.equal(auditEntries[0].action, 'event.correct');
    assert.equal(auditEntries[0].metadata.via, 'sync');
  } finally {
    eventsRepo.findByEditionNumber = original.findEvent;
    eventsRepo.findByEditionNumberLean = original.findLean;
    eventsRepo.findAllForRecalc = original.findAllEvents;
    eventsRepo.findAnyByDateRange = original.findAnyByDateRange;
    eventsRepo.saveEvent = original.saveEvent;
    usersRepo.findByNormalizedRunnerIds = original.findUsers;
    usersRepo.findAllForRecalc = original.findAllUsers;
    usersRepo.saveUser = original.saveUser;
    FiveKVerdeAuditLog.create = original.createAudit;
  }
});

test('syncEventDraft submits director new events for review and keeps simulated events pending', async () => {
  const original = {
    findEvent: eventsRepo.findByEditionNumber, findLean: eventsRepo.findByEditionNumberLean,
    create: eventsRepo.createEvent, findDraft: eventsRepo.findByDraftId, findRange: eventsRepo.findAnyByDateRange,
    findAllEvents: eventsRepo.findAllForRecalc, saveEvent: eventsRepo.saveEvent,
    findUsers: usersRepo.findByNormalizedRunnerIds, findAllUsers: usersRepo.findAllForRecalc,
    saveUser: usersRepo.saveUser, createAudit: FiveKVerdeAuditLog.create,
  };
  const created = [];
  const auditEntries = [];
  let savedLean = null;
  try {
    eventsRepo.findByEditionNumber = async () => null;
    eventsRepo.findByDraftId = async () => null;
    eventsRepo.findAnyByDateRange = async () => null;
    eventsRepo.createEvent = async (doc) => {
      const event = { ...doc, markModified() {}, toObject() { return { ...this }; } };
      created.push(event);
      savedLean = event;
      return event;
    };
    eventsRepo.findByEditionNumberLean = async () => savedLean;
    eventsRepo.findAllForRecalc = async () => [];
    eventsRepo.saveEvent = async () => {};
    usersRepo.findByNormalizedRunnerIds = async () => [];
    usersRepo.findAllForRecalc = async () => [];
    usersRepo.saveUser = async () => {};
    FiveKVerdeAuditLog.create = async (entry) => { auditEntries.push(entry); return entry; };

    const directorPayload = {
      draftId: 'director-draft', editionNumber: 21, date: '2026-06-01T08:00:00Z', locationName: 'Playa Park',
      distanceKm: 5, finishers: [{ position: 1, runnerId: 'R1', timeSeconds: 1200 }],
    };
    const directorResult = await syncEventDraft(directorPayload, { scope: 'race_director', runnerId: 'D1' });
    assert.equal(directorResult.pendingReview, true);
    assert.equal(created[0].status, 'pending_review');
    assert.equal(auditEntries[0].action, 'event.submit_review');

    const simulatedResult = await syncEventDraft({
      ...directorPayload, draftId: 'sim-draft', editionNumber: 22, simulated: true,
    }, { scope: 'admin', runnerId: 'A1' });
    assert.equal(simulatedResult.pendingReview, true);
    assert.equal(created[1].status, 'pending_review');
    assert.equal(created[1].simulated, true);
    assert.equal(auditEntries[1].action, 'event.submit_review');
  } finally {
    eventsRepo.findByEditionNumber = original.findEvent;
    eventsRepo.findByEditionNumberLean = original.findLean;
    eventsRepo.createEvent = original.create;
    eventsRepo.findByDraftId = original.findDraft;
    eventsRepo.findAnyByDateRange = original.findRange;
    eventsRepo.findAllForRecalc = original.findAllEvents;
    eventsRepo.saveEvent = original.saveEvent;
    usersRepo.findByNormalizedRunnerIds = original.findUsers;
    usersRepo.findAllForRecalc = original.findAllUsers;
    usersRepo.saveUser = original.saveUser;
    FiveKVerdeAuditLog.create = original.createAudit;
  }
});

test('buildFinisherDocs links known users and keeps unknown rows', () => {
  const users = new Map([['a1', { _id: 'u1', runnerId: 'A1', normalizedRunnerId: 'a1', firstName: 'Ana', lastName: 'Uno', showFullName: true, gender: 'Female', club: 'Club' }]]);
  const docs = buildFinisherDocs([
    { position: 2, runnerId: 'Unknown', isUnknown: true, timeSeconds: 1400 },
    { position: 1, runnerId: 'A1', timeSeconds: 1200 },
  ], users, 5);
  assert.equal(docs[0].user, 'u1');
  assert.equal(docs[0].displayNameSnapshot, 'Ana Uno');
  assert.equal(docs[0].paceSecondsPerKm, 240);
  assert.equal(docs[0].isPB, false);
  assert.equal(docs[1].user, null);
  assert.equal(docs[1].isUnknown, true);
  assert.equal(docs[1].displayNameSnapshot, 'Unknown');
});
