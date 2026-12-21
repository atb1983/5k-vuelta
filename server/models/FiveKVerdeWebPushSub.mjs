import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  endpoint: { type: String, required: true, unique: true, trim: true, maxlength: 2048 },
  p256dh: { type: String, required: true, trim: true, maxlength: 255 },
  auth: { type: String, required: true, trim: true, maxlength: 255 },
  normalizedRunnerId: { type: String, required: true, trim: true, lowercase: true, index: true },
  runnerId: { type: String, default: '', trim: true, maxlength: 20 },
  platform: { type: String, default: 'web', trim: true, maxlength: 20 },
}, { timestamps: true });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeWebPushSub = fiveKConnection.models.FiveKVerdeWebPushSub
  || fiveKConnection.model('FiveKVerdeWebPushSub', schema, 'fivek_verde_web_push_subs');
