import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  courseSlug: { type: String, required: true, trim: true, default: 'ciudad-real-playa-park', index: true },
  date: { type: String, required: true, trim: true }, // YYYY-MM-DD
  role: { type: String, required: true, trim: true, maxlength: 120 },
  runnerId: { type: String, default: '', trim: true, maxlength: 20 },
  normalizedRunnerId: { type: String, default: '', trim: true, lowercase: true },
  name: { type: String, default: '', trim: true, maxlength: 120 },
  simulated: { type: Boolean, default: false },
  createdByRunnerId: { type: String, default: '', trim: true },
}, { timestamps: true });

schema.index({ courseSlug: 1, date: 1 });
schema.index({ courseSlug: 1, date: 1, role: 1, normalizedRunnerId: 1, name: 1 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeVolunteerRoster = fiveKConnection.models.FiveKVerdeVolunteerRoster
  || fiveKConnection.model('FiveKVerdeVolunteerRoster', schema, 'fivek_verde_volunteer_roster');
