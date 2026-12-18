/**
 * Stats for 5K La Vuelta Verde.
 * Age-grade standards are loaded from data/ageGradeStandards.json. The
 * current values are approximate and must be replaced with licensed
 * standards before production launch (PR-5KV-14).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const standardsPath = path.resolve(__dirname, '../../data/ageGradeStandards.json');

function loadStandards() {
  try {
    const raw = JSON.parse(fs.readFileSync(standardsPath, 'utf8'));
    return raw && typeof raw.standards === 'object' && raw.standards ? raw.standards : {};
  } catch {
    return {};
  }
}

const AGE_GRADE_5K = loadStandards();

function nearestAge(age) {
  const ages = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];
  let best = ages[0];
  for (const a of ages) if (Math.abs(a - age) < Math.abs(best - age)) best = a;
  return best;
}

function yearInTimeZone(date, timezone) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Europe/Madrid',
      year: 'numeric',
    }).formatToParts(d);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    return Number.isFinite(year) ? year : d.getUTCFullYear();
  } catch {
    return d.getUTCFullYear();
  }
}

export function ageOnDate(birthYear, date, timezone = 'Europe/Madrid') {
  if (!birthYear || !date) return null;
  const year = yearInTimeZone(date, timezone);
  if (!year) return null;
  const age = year - Number(birthYear);
  return Number.isFinite(age) && age > 0 && age < 120 ? age : null;
}

export function ageGroup(gender, birthYear, date, timezone = 'Europe/Madrid') {
  if (gender !== 'Male' && gender !== 'Female') return '';
  const age = ageOnDate(birthYear, date, timezone);
  if (!age) return '';
  const unit = gender === 'Female' ? 'W' : 'M';
  if (age <= 10) return `J${unit}10`;
  if (age <= 14) return `J${unit}11-14`;
  if (age <= 17) return `J${unit}15-17`;
  if (age <= 19) return `S${unit}18-19`;
  if (age <= 34) {
    const band = Math.floor(age / 5) * 5;
    return `S${unit}${band}-${band + 4}`;
  }
  if (age >= 90) return `V${unit}90+`;
  const band = Math.floor(age / 5) * 5;
  return `V${unit}${band}-${band + 4}`;
}

export function ageGradePercent(gender, birthYear, date, timeSeconds, timezone = 'Europe/Madrid') {
  const age = ageOnDate(birthYear, date, timezone);
  const seconds = Number(timeSeconds);
  if (!age || !Number.isFinite(seconds) || seconds <= 0) return null;
  // Guard against impossible 5K times producing nonsense percentages.
  if (seconds < 300) return null;
  const table = AGE_GRADE_5K[gender];
  if (!table) return null;
  const std = table[String(nearestAge(Math.max(20, Math.min(80, age))))];
  if (!std) return null;
  const pct = (std / seconds) * 100;
  if (!Number.isFinite(pct) || pct <= 0 || pct > 150) return null;
  return Math.round(pct * 100) / 100;
}

export function isFirstTimer(totalRunsBeforeThisEvent) {
  return Number(totalRunsBeforeThisEvent || 0) === 0;
}

const MILESTONES = [10, 25, 50, 100, 250, 500];

export function milestone(totalRuns) {
  const n = Number(totalRuns);
  return MILESTONES.includes(n) ? n : null;
}

export function nextMilestone(totalRuns) {
  const n = Number(totalRuns || 0);
  return MILESTONES.find((m) => m > n) || null;
}

export function volunteerMilestone(totalVolunteer) {
  const n = Number(totalVolunteer);
  return MILESTONES.includes(n) ? n : null;
}

export function nextVolunteerMilestone(totalVolunteer) {
  const n = Number(totalVolunteer || 0);
  return MILESTONES.find((m) => m > n) || null;
}

export function computePb(totalRunsBeforeThisEvent, previousPbSeconds, timeSeconds) {
  const prevRuns = Number(totalRunsBeforeThisEvent || 0);
  const time = Number(timeSeconds);
  if (!Number.isFinite(time) || time <= 0) return { isPB: false, newPbSeconds: previousPbSeconds ?? null };
  if (prevRuns <= 0) return { isPB: false, newPbSeconds: time }; // first finish establishes PB but not "New PB" badge
  if (previousPbSeconds == null) return { isPB: true, newPbSeconds: time };
  if (time < Number(previousPbSeconds)) return { isPB: true, newPbSeconds: time };
  return { isPB: false, newPbSeconds: Number(previousPbSeconds) };
}

export function computeFinisherStats({ user, finishersBefore = 0, previousPbSeconds = null, gender, birthYear, date, timeSeconds, timezone = 'Europe/Madrid' }) {
  const ag = ageGroup(gender, birthYear, date, timezone);
  const agPct = ageGradePercent(gender, birthYear, date, timeSeconds, timezone);
  const pb = computePb(finishersBefore, previousPbSeconds, timeSeconds);
  return {
    ageGroup: ag,
    ageGrade: agPct,
    isPB: pb.isPB,
    isFirstTimer: isFirstTimer(finishersBefore),
    newPbSeconds: pb.newPbSeconds,
  };
}
