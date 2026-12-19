import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  courseSlug: { type: String, required: true, trim: true, default: 'ciudad-real-playa-park', index: true },
  date: { type: String, required: true, trim: true }, // YYYY-MM-DD
  runnerId: { type: String, default: '', trim: true, maxlength: 20 },
  normalizedRunnerId: { type: String, default: '', trim: true, lowercase: true, index: true },
  displayName: { type: String, default: '', trim: true, maxlength: 120 },
}, { timestamps: true });

schema.index({ courseSlug: 1, date: 1, normalizedRunnerId: 1 }, { unique: true, sparse: true });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeAttendanceIntent = fiveKConnection.models.FiveKVerdeAttendanceIntent
  || fiveKConnection.model('FiveKVerdeAttendanceIntent', schema, 'fivek_verde_attendance_intents');
