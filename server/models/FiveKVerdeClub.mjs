import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, trim: true, maxlength: 90, unique: true, sparse: true },
  type: { type: String, enum: ['running', 'athletics', 'trail', 'other'], default: 'running' },
  location: { type: String, default: '', trim: true, maxlength: 120 },
  description: { type: String, default: '', trim: true, maxlength: 600 },
  website: { type: String, default: '', trim: true, maxlength: 254 },
  stravaUrl: { type: String, default: '', trim: true, maxlength: 254 },
  logoUrl: { type: String, default: '', trim: true, maxlength: 500 },
  active: { type: Boolean, default: true },
}, { timestamps: true });

schema.index({ name: 1, location: 1 }, { unique: true });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeClub = fiveKConnection.models.FiveKVerdeClub || fiveKConnection.model('FiveKVerdeClub', schema, 'fivek_verde_clubs');

// Drop the legacy single-field unique index on `name` so clubs can share a name in different locations.
try {
  fiveKConnection.once('open', () => {
    fiveKConnection.collection('fivek_verde_clubs').dropIndex('name_1').catch(() => {});
  });
} catch { /* ignore */ }
