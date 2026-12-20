import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 80 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  distanceKm: { type: Number, default: 5, min: 1, max: 100 },
  simulated: { type: Boolean, default: true },
  createdByRunnerId: { type: String, default: '', trim: true },
}, { timestamps: true });

schema.index({ simulated: 1 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeSimulatedCourse = fiveKConnection.models.FiveKVerdeSimulatedCourse
  || fiveKConnection.model('FiveKVerdeSimulatedCourse', schema, 'fivek_verde_simulated_courses');
