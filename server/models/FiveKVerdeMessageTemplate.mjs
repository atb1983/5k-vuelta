import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
  channel: { type: String, enum: ['email', 'push', 'banner'], required: true },
  subject: { type: String, default: '', trim: true, maxlength: 200 },
  title: { type: String, default: '', trim: true, maxlength: 200 },
  body: { type: String, default: '', trim: true, maxlength: 10000 },
  enabled: { type: Boolean, default: true },
  fallbackEmail: { type: Boolean, default: false },
  updatedByRunnerId: { type: String, default: '', trim: true },
}, { timestamps: true });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeMessageTemplate = fiveKConnection.models.FiveKVerdeMessageTemplate
  || fiveKConnection.model('FiveKVerdeMessageTemplate', schema, 'fivek_verde_message_templates');
