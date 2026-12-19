import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  courseSlug: { type: String, required: true, trim: true, default: 'ciudad-real-playa-park', index: true },
  date: { type: String, required: true, trim: true }, // YYYY-MM-DD
  runnerId: { type: String, default: '', trim: true, maxlength: 20 },
  normalizedRunnerId: { type: String, default: '', trim: true, lowercase: true, index: true },
  displayName: { type: String, default: '', trim: true, maxlength: 120 },
  note: { type: String, default: '', trim: true, maxlength: 280 },
  status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending', index: true },
  reviewedByRunnerId: { type: String, default: '', trim: true },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: '', trim: true, maxlength: 500 },
}, { timestamps: true });

schema.index({ courseSlug: 1, date: 1, status: 1 });
schema.index({ courseSlug: 1, date: 1, normalizedRunnerId: 1 }, { unique: true, sparse: true });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeVolunteerRequest = fiveKConnection.models.FiveKVerdeVolunteerRequest
  || fiveKConnection.model('FiveKVerdeVolunteerRequest', schema, 'fivek_verde_volunteer_requests');
