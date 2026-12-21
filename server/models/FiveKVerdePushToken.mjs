import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  token: { type: String, required: true, unique: true, trim: true, maxlength: 4096 },
  normalizedRunnerId: { type: String, required: true, trim: true, lowercase: true, index: true },
  runnerId: { type: String, default: '', trim: true, maxlength: 20 },
  platform: { type: String, default: 'android', trim: true, maxlength: 20 },
}, { timestamps: true });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdePushToken = fiveKConnection.models.FiveKVerdePushToken
  || fiveKConnection.model('FiveKVerdePushToken', schema, 'fivek_verde_push_tokens');
