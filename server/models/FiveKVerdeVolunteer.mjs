import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  courseSlug: { type: String, required: true, trim: true, default: 'ciudad-real-playa-park', index: true },
  runnerId: { type: String, default: '', trim: true, maxlength: 20 },
  normalizedRunnerId: { type: String, default: '', trim: true, lowercase: true },
  name: { type: String, default: '', trim: true, maxlength: 120 },
  normalizedName: { type: String, default: '', trim: true, lowercase: true },
  defaultRole: { type: String, default: 'Voluntario', trim: true, maxlength: 120 },
  simulated: { type: Boolean, default: false },
  createdByRunnerId: { type: String, default: '', trim: true },
}, { timestamps: true });

schema.index({ courseSlug: 1, createdAt: 1 });
schema.index({ courseSlug: 1, normalizedRunnerId: 1 });
schema.index({ courseSlug: 1, normalizedName: 1 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeVolunteer = fiveKConnection.models.FiveKVerdeVolunteer
  || fiveKConnection.model('FiveKVerdeVolunteer', schema, 'fivek_verde_volunteers');
