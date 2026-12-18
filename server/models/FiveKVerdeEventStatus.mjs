import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  courseSlug: { type: String, required: true, trim: true, index: true },
  eventDate: { type: String, required: true, trim: true }, // YYYY-MM-DD
  editionNumber: { type: Number, default: null },
  state: { type: String, enum: ['normal', 'warning', 'cancelled'], default: 'normal' },
  message: { type: String, default: '', trim: true, maxlength: 500 },
  updatedByRunnerId: { type: String, default: '' },
}, { timestamps: true });

schema.index({ courseSlug: 1, eventDate: 1 }, { unique: true });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeEventStatus = fiveKConnection.models.FiveKVerdeEventStatus
  || fiveKConnection.model('FiveKVerdeEventStatus', schema, 'fivek_verde_event_statuses');
