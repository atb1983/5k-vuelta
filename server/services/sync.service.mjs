import crypto from 'node:crypto';
import { eventsRepo } from '../repositories/events.repo.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';
import { FiveKVerdeAuditLog } from '../models/FiveKVerdeAuditLog.mjs';
import { recalcAllStats } from './recalc.service.mjs';
import { formatVolunteerRoles } from '../../web/js/volunteer-roles.js';

export function safeName(user) {
  const full = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  if (user?.showFullName && full) return full;
  return user?.runnerId ? `@${user.runnerId}` : 'Unknown';
}

function pacePerKm(timeSeconds, distanceKm) {
  const d = Number(distanceKm) || 5;
  const time = Number(timeSeconds) || 0;
  if (!(d > 0) || !(time > 0)) return 0;
  return Math.max(1, Math.round(time / d));
}

function canonicalDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value || '') : d.toISOString();
}

export function normalizeVolunteers(payload = {}) {
  const list = Array.isArray(payload.volunteers) ? payload.volunteers : [];
  return list
    .map((v) => ({
      runnerId: String(v?.runnerId || '').trim(),
      name: String(v?.name || '').trim().slice(0, 120),
      role: formatVolunteerRoles(v?.role).slice(0, 120),
    }))
    .filter((v) => v.runnerId || v.name);
}

export function draftFingerprint(payload = {}) {
  const data = {
    editionNumber: Number(payload.editionNumber),
    date: canonicalDate(payload.date),
    timezone: payload.timezone || 'Europe/Madrid',
    locationName: payload.locationName || '5K La Vuelta Verde',
    distanceKm: Number(payload.distanceKm || 5),
    volunteersCount: Number(payload.volunteersCount || 0),
    volunteers: normalizeVolunteers(payload),
    recordedByRunnerId: payload.recordedByRunnerId || '',
    notes: payload.notes || '',
    reviewerNotes: payload.reviewerNotes || '',
    preStartChecklist: {
      routeReviewedAt: String(payload?.preStartChecklist?.routeReviewedAt || ''),
      volunteersAssignedAt: String(payload?.preStartChecklist?.volunteersAssignedAt || ''),
      timerAssignedAt: String(payload?.preStartChecklist?.timerAssignedAt || ''),
      scannerReadyAt: String(payload?.preStartChecklist?.scannerReadyAt || ''),
    },
    finishers: (Array.isArray(payload.finishers) ? payload.finishers : [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((f) => ({
        position: f.position,
        tokenCode: f.tokenCode || '',
        runnerId: String(f.runnerId || '').trim(),
        isUnknown: !!f.isUnknown,
        timeSeconds: Number(f.timeSeconds),
      })),
  };
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

export function assertUniqueFinishers(finishersInput = []) {
  const seenPos = new Set();
  const seenRunner = new Set();
  for (const f of finishersInput) {
    if (seenPos.has(f.position)) {
      const err = new Error('DUPLICATE_POSITION');
      err.code = 'DUPLICATE_POSITION';
      throw err;
    }
    seenPos.add(f.position);
    const rid = String(f.runnerId || '').trim().toLowerCase();
    if (rid) {
      if (seenRunner.has(rid)) {
        const err = new Error('DUPLICATE_RUNNER');
        err.code = 'DUPLICATE_RUNNER';
        throw err;
      }
      seenRunner.add(rid);
    }
  }
  return [...seenRunner];
}

export function buildFinisherDocs(finishersInput, usersByNorm, distanceKm) {
  return finishersInput
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((f) => {
      const rid = String(f.runnerId || '').trim();
      const norm = rid.toLowerCase();
      const u = norm ? usersByNorm.get(norm) : null;
      const isUnknown = !!f.isUnknown || !u;
      return {
        position: f.position,
        tokenCode: f.tokenCode || '',
        isUnknown,
        user: u?._id || null,
        runnerIdSnapshot: u?.runnerId || (rid || 'Unknown'),
        displayNameSnapshot: u ? safeName(u) : (rid || 'Unknown'),
        genderSnapshot: u?.gender || '',
        genderPosition: null,
        genderTotal: null,
        ageGroupSnapshot: '',
        ageGrade: null,
        clubSnapshot: u?.club || '',
        timeSeconds: f.timeSeconds,
        paceSecondsPerKm: pacePerKm(f.timeSeconds, distanceKm),
        isPB: false,
        isFirstTimer: false,
        userCurrentPBSeconds: null,
        userTotalRunsAtEvent: 0,
      };
    });
}

function buildFinishersForPayload(payload, users) {
  const finishersInput = Array.isArray(payload.finishers) ? payload.finishers : [];
  const byNorm = new Map(users.map((u) => [String(u.normalizedRunnerId), u]));
  const distanceKm = payload.distanceKm || 5;
  return { distanceKm, finishers: buildFinisherDocs(finishersInput, byNorm, distanceKm) };
}

async function assertNoSameDayEvent(courseSlug, dateValue, excludeEditionNumber = null) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return;
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
  const sameDay = await eventsRepo.findAnyByDateRange(start, end, courseSlug);
  if (sameDay && Number(sameDay.editionNumber) !== Number(excludeEditionNumber)) {
    const err = new Error('SAME_DAY_CONFLICT');
    err.code = 'SAME_DAY_CONFLICT';
    err.editionNumber = sameDay.editionNumber;
    throw err;
  }
}

export async function syncEventDraft(payload, actor = {}) {
  const editionNumber = Number(payload.editionNumber);
  const courseSlug = String(payload.courseSlug || 'ciudad-real-playa-park').trim().toLowerCase() || 'ciudad-real-playa-park';
  const isAdmin = actor.scope === 'admin';
  const isRaceDirector = actor.scope === 'race_director';
  const isPrivileged = isAdmin || isRaceDirector;
  const existing = await eventsRepo.findByEditionNumber(editionNumber, courseSlug);

  if (existing) {
    const sameDraft = Boolean(payload.draftId && existing.draftId && existing.draftId === payload.draftId);

    // Idempotent replay of the same draft payload.
    if (sameDraft && existing.draftFingerprint) {
      const incoming = draftFingerprint(payload);
      if (existing.draftFingerprint === incoming) return { event: existing.toObject(), idempotent: true };
      // Volunteer updating their own pending draft: allow (same draftId, new content).
      if (!isPrivileged && existing.status !== 'pending_review') {
        const err = new Error('DRAFT_CONFLICT');
        err.code = 'DRAFT_CONFLICT';
        throw err;
      }
      // Admin/director may update any same-draft payload; volunteer may update only pending_review.
    } else if (!sameDraft && !isPrivileged) {
      const err = new Error('EDITION_CONFLICT');
      err.code = 'EDITION_CONFLICT';
      throw err;
    } else if (sameDraft && !existing.draftFingerprint) {
      return { event: existing.toObject(), idempotent: true };
    }

    // Volunteer can only update their own pending review draft.
    if (!isPrivileged && existing.status !== 'pending_review') {
      const err = new Error('EDITION_CONFLICT');
      err.code = 'EDITION_CONFLICT';
      throw err;
    }

    const finishersInput = Array.isArray(payload.finishers) ? payload.finishers : [];
    const runnerIds = assertUniqueFinishers(finishersInput);
    const users = await usersRepo.findByNormalizedRunnerIds(runnerIds);
    const { distanceKm, finishers } = buildFinishersForPayload(payload, users);
    await assertNoSameDayEvent(courseSlug, payload.date, editionNumber);
    existing.date = new Date(payload.date);
    existing.timezone = payload.timezone || existing.timezone || 'Europe/Madrid';
    existing.courseSlug = payload.courseSlug || existing.courseSlug || 'ciudad-real-playa-park';
    existing.simulated = !!existing.simulated || !!payload.simulated || String(payload.draftId || '').startsWith('draft_sim_') || String(payload.notes || '').includes('Evento simulado');
    existing.locationName = payload.locationName || existing.locationName;
    existing.distanceKm = distanceKm;
    existing.volunteersCount = payload.volunteersCount ?? existing.volunteersCount ?? 0;
    existing.volunteers = normalizeVolunteers(payload);
    existing.recordedByRunnerId = payload.recordedByRunnerId || actor.runnerId || existing.recordedByRunnerId || '';
    existing.notes = payload.notes || '';
    existing.reviewerNotes = payload.reviewerNotes || '';
    if (payload.preStartChecklist && typeof payload.preStartChecklist === 'object') existing.preStartChecklist = payload.preStartChecklist;
    existing.draftId = payload.draftId || existing.draftId || null;
    existing.draftFingerprint = payload.draftId ? draftFingerprint(payload) : existing.draftFingerprint;
    existing.finishers = finishers;

    // Volunteers submit for review. Race directors and admins publish directly.
    const wasPublic = existing.status === 'published' || existing.status === 'corrected';
    const canPublishDirect = !payload.simulated && !existing.simulated && isPrivileged;
    const adminCorrectsPublic = isAdmin && wasPublic;
    const publishedDirect = canPublishDirect && !adminCorrectsPublic;
    existing.status = adminCorrectsPublic ? 'corrected' : (publishedDirect ? 'published' : 'pending_review');
    await eventsRepo.saveEvent(existing);
    if (adminCorrectsPublic || publishedDirect) await recalcAllStats();

    const saved = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
    const actorLabel = isAdmin ? 'Admin' : (isRaceDirector ? 'Race director' : 'Volunteer');
    const auditAction = adminCorrectsPublic ? 'event.correct' : (publishedDirect ? 'event.publish_sync' : 'event.submit_review');
    try {
      await FiveKVerdeAuditLog.create({
        actorType: canPublishDirect ? 'admin' : 'volunteer',
        actorRunnerId: actor.runnerId || '',
        action: auditAction,
        targetType: 'event',
        targetId: String(editionNumber),
        summary: adminCorrectsPublic
          ? `Admin corrected event #${editionNumber} via sync`
          : (publishedDirect
            ? `${actorLabel} published event #${editionNumber} via sync`
            : `${actorLabel} submitted event #${editionNumber} for review`),
        metadata: { finishers: finishers.length, eventDate: new Date(payload.date).toISOString().slice(0, 10), via: 'sync', status: existing.status },
      });
    } catch {
      // audit failure should not hide the saved event
    }
    return { event: saved || existing.toObject(), idempotent: false, corrected: adminCorrectsPublic, pendingReview: !canPublishDirect };
  }

  // Reject draftId reuse for a different edition.
  if (payload.draftId) {
    const draftUsed = await eventsRepo.findByDraftId(payload.draftId);
    if (draftUsed) {
      const err = new Error('DRAFT_CONFLICT');
      err.code = 'DRAFT_CONFLICT';
      throw err;
    }
  }

  const finishersInput = Array.isArray(payload.finishers) ? payload.finishers : [];
  const runnerIds = assertUniqueFinishers(finishersInput);
  const users = await usersRepo.findByNormalizedRunnerIds(runnerIds);
  const { distanceKm, finishers } = buildFinishersForPayload(payload, users);
  await assertNoSameDayEvent(courseSlug, payload.date, null);

  // Volunteers submit for review. Race directors and admins publish directly (except simulated events).
  const simulated = !!payload.simulated || String(payload.draftId || '').startsWith('draft_sim_') || String(payload.notes || '').includes('Evento simulado');
  const canPublishDirect = !simulated && isPrivileged;
  const status = canPublishDirect ? 'published' : 'pending_review';
  const event = await eventsRepo.createEvent({
    editionNumber,
    courseSlug,
    draftId: payload.draftId || null,
    draftFingerprint: payload.draftId ? draftFingerprint(payload) : null,
    simulated,
    date: new Date(payload.date),
    timezone: payload.timezone || 'Europe/Madrid',
    locationName: payload.locationName || '5K La Vuelta Verde',
    distanceKm,
    volunteersCount: payload.volunteersCount || 0,
    volunteers: normalizeVolunteers(payload),
    recordedByRunnerId: payload.recordedByRunnerId || actor.runnerId || '',
    notes: payload.notes || '',
    reviewerNotes: payload.reviewerNotes || '',
    preStartChecklist: payload.preStartChecklist && typeof payload.preStartChecklist === 'object' ? payload.preStartChecklist : undefined,
    finishers,
    status,
  });

  if (canPublishDirect) await recalcAllStats();
  const saved = await eventsRepo.findByEditionNumberLean(editionNumber, courseSlug);
  const actorLabel = isAdmin ? 'Admin' : (isRaceDirector ? 'Race director' : 'Volunteer');
  try {
    await FiveKVerdeAuditLog.create({
      actorType: canPublishDirect ? 'admin' : 'volunteer',
      actorRunnerId: actor.runnerId || '',
      action: canPublishDirect ? 'event.publish_sync' : 'event.submit_review',
      targetType: 'event',
      targetId: String(event.editionNumber),
      summary: canPublishDirect
        ? `${actorLabel} published event #${event.editionNumber} via sync`
        : `${actorLabel} submitted event #${event.editionNumber} for review`,
      metadata: { draftId: payload.draftId || null, finishers: finishers.length, eventDate: new Date(event.date).toISOString().slice(0, 10), status },
    });
  } catch {
    // audit failure should not hide the saved event
  }

  return { event: saved || event.toObject(), idempotent: false, pendingReview: !canPublishDirect };
}
