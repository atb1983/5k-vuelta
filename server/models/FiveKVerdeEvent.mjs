import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const finisherSchema = new mongoose.Schema({
  position: { type: Number, required: true, min: 1 },
  tokenCode: { type: String, default: '' },
  isUnknown: { type: Boolean, default: false },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'FiveKVerdeUser', default: null },
  runnerIdSnapshot: { type: String, default: 'Unknown' },
  displayNameSnapshot: { type: String, default: 'Unknown' },
  genderSnapshot: { type: String, default: '' },
  genderPosition: { type: Number, default: null },
  genderTotal: { type: Number, default: null },
  ageGroupSnapshot: { type: String, default: '' },
  ageGrade: { type: Number, default: null },
  clubSnapshot: { type: String, default: '' },
  timeSeconds: { type: Number, required: true, min: 0 },
  paceSecondsPerKm: { type: Number, required: true, min: 0 },
  isPB: { type: Boolean, default: false },
  isFirstTimer: { type: Boolean, default: false },
  userCurrentPBSeconds: { type: Number, default: null },
  userTotalRunsAtEvent: { type: Number, default: 0 },
}, { _id: false });

const volunteerSchema = new mongoose.Schema({
  runnerId: { type: String, default: '', trim: true, maxlength: 20 },
  name: { type: String, default: '', trim: true, maxlength: 120 },
  role: { type: String, default: 'Voluntario', trim: true, maxlength: 120 },
}, { _id: false });

const schema = new mongoose.Schema({
  editionNumber: { type: Number, required: true, min: 1 },
  courseSlug: { type: String, default: 'ciudad-real-playa-park', trim: true, index: true },
  draftId: { type: String, default: null, index: true },
  draftFingerprint: { type: String, default: null },
  date: { type: Date, required: true },
  timezone: { type: String, default: 'Europe/Madrid' },
  locationName: { type: String, default: '5K La Vuelta Verde' },
  distanceKm: { type: Number, default: 5.0 },
  volunteersCount: { type: Number, default: 1, min: 0 },
  volunteers: [volunteerSchema],
  recordedByRunnerId: { type: String, default: '' },
  notes: { type: String, default: '', maxlength: 1000 },
  reviewerNotes: { type: String, default: '', maxlength: 1000 },
  preStartChecklist: {
    routeReviewedAt: { type: String, default: '' },
    volunteersAssignedAt: { type: String, default: '' },
    timerAssignedAt: { type: String, default: '' },
    scannerReadyAt: { type: String, default: '' },
  },
  simulated: { type: Boolean, default: false },
  finishers: [finisherSchema],
  status: { type: String, enum: ['pending_review', 'published', 'corrected', 'discarded'], default: 'published' },
  discardedAt: { type: Date, default: null },
  discardedByRunnerId: { type: String, default: '' },
  publicStatus: { type: String, enum: ['normal', 'warning', 'cancelled'], default: 'normal' },
  publicStatusMessage: { type: String, default: '', trim: true, maxlength: 500 },
}, { timestamps: true });

// Edition numbers are unique per course (not globally).
schema.index({ courseSlug: 1, editionNumber: 1 }, { unique: true });
schema.index({ date: -1, editionNumber: -1 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeEvent = fiveKConnection.models.FiveKVerdeEvent || fiveKConnection.model('FiveKVerdeEvent', schema, 'fivek_verde_events');
