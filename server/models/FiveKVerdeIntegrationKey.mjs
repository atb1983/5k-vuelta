import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  keyId: { type: String, required: true, unique: true, trim: true },
  label: { type: String, required: true, trim: true, maxlength: 80 },
  keyPrefix: { type: String, required: true, trim: true },
  keyMasked: { type: String, required: true, trim: true },
  // Only a SHA-256 hash of the secret is stored. The full key is shown once.
  keyHash: { type: String, required: true, unique: true, trim: true },
  active: { type: Boolean, default: true },
  createdByRunnerId: { type: String, default: '', trim: true },
  lastUsedAt: { type: Date, default: null },
  requestCount: { type: Number, default: 0, min: 0 },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });

schema.index({ active: 1, createdAt: -1 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeIntegrationKey = fiveKConnection.models.FiveKVerdeIntegrationKey
  || fiveKConnection.model('FiveKVerdeIntegrationKey', schema, 'fivek_verde_integration_keys');
