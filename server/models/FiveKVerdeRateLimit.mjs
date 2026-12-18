import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  count: { type: Number, default: 0 },
  resetAt: { type: Date, required: true },
}, { versionKey: false });

schema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeRateLimit = fiveKConnection.models.FiveKVerdeRateLimit || fiveKConnection.model('FiveKVerdeRateLimit', schema, 'fivek_verde_rate_limits');
