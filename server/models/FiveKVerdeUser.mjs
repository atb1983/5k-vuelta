import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  runnerId: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 20, match: /^[a-zA-Z0-9_-]+$/ },
  normalizedRunnerId: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  sessionVersion: { type: Number, default: 0 },
  firstName: { type: String, default: '', trim: true, maxlength: 60 },
  lastName: { type: String, default: '', trim: true, maxlength: 60 },
  showFullName: { type: Boolean, default: true },
  email: { type: String, default: null, trim: true, lowercase: true, maxlength: 254 },
  googleSub: { type: String, default: null, trim: true, maxlength: 128 },
  emailVerified: { type: Boolean, default: false },
  emailVerificationTokenHash: { type: String, default: null, select: false },
  emailVerificationExpiresAt: { type: Date, default: null, select: false },
  club: { type: String, default: '', trim: true, maxlength: 80 },
  gender: { type: String, enum: ['Male', 'Female', 'Other', ''], default: '' },
  birthYear: { type: Number, min: 1900, max: 2100, default: null },
  isAdmin: { type: Boolean, default: false },
  isVolunteer: { type: Boolean, default: false },
  isRaceDirector: { type: Boolean, default: false },
  simulated: { type: Boolean, default: false },
  simulatedBaseRuns: { type: Number, default: 0, min: 0 },
  simulatedBasePbSeconds: { type: Number, default: null, min: 0 },
  totalRuns: { type: Number, default: 0 },
  pbSeconds: { type: Number, default: null },
  pbEventNumber: { type: Number, default: null },
  bestPosition: { type: Number, default: null },
  bestAgeGrade: { type: Number, default: null },
  volunteerCount: { type: Number, default: 0 },
  pushNotificationsDisabled: { type: Boolean, default: false },
  commPrefs: {
    type: new mongoose.Schema({
      results: { type: Boolean, default: true },
      reminders: { type: Boolean, default: true },
      volunteer: { type: Boolean, default: true },
      news: { type: Boolean, default: true },
    }, { _id: false }),
    default: () => ({ results: true, reminders: true, volunteer: true, news: true }),
  },
  dismissedNoticeKeys: { type: [String], default: [] },
  volunteerRoles: { type: [String], default: [] },
  volunteerCourses: { type: [String], default: [] },
  resetPasswordTokenHash: { type: String, default: null, select: false },
  resetPasswordExpiresAt: { type: Date, default: null, select: false },
}, { timestamps: true });

schema.index({ email: 1 });
schema.index({ googleSub: 1 }, { sparse: true });
schema.index({ simulated: 1 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeUser = fiveKConnection.models.FiveKVerdeUser || fiveKConnection.model('FiveKVerdeUser', schema, 'fivek_verde_users');
