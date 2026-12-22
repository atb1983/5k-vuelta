import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  requestedSlug: { type: String, default: '', trim: true, maxlength: 90, index: true },
  requestKey: { type: String, required: true, trim: true, maxlength: 220, index: true },
  clubName: { type: String, required: true, trim: true, maxlength: 80 },
  type: { type: String, enum: ['running', 'athletics', 'trail', 'other'], default: 'running' },
  location: { type: String, default: '', trim: true, maxlength: 120 },
  description: { type: String, default: '', trim: true, maxlength: 600 },
  website: { type: String, default: '', trim: true, maxlength: 254 },
  stravaUrl: { type: String, default: '', trim: true, maxlength: 254 },
  logoUrl: { type: String, default: '', trim: true, maxlength: 500 },
  note: { type: String, default: '', trim: true, maxlength: 500 },
  runnerId: { type: String, default: '', trim: true, maxlength: 20 },
  normalizedRunnerId: { type: String, default: '', trim: true, lowercase: true, index: true },
  displayName: { type: String, default: '', trim: true, maxlength: 120 },
  email: { type: String, default: '', trim: true, maxlength: 254 },
  status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending', index: true },
  reviewedByRunnerId: { type: String, default: '', trim: true },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: '', trim: true, maxlength: 500 },
  createdClubId: { type: String, default: '', trim: true },
  createdClubSlug: { type: String, default: '', trim: true },
}, { timestamps: true });

schema.index({ normalizedRunnerId: 1, requestKey: 1 }, { unique: true });
schema.index({ status: 1, createdAt: 1 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeClubVerificationRequest = fiveKConnection.models.FiveKVerdeClubVerificationRequest
  || fiveKConnection.model('FiveKVerdeClubVerificationRequest', schema, 'fivek_verde_club_verification_requests');
