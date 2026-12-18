import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  actorType: { type: String, enum: ['volunteer', 'admin', 'system'], required: true },
  actorRunnerId: { type: String, default: '' },
  action: { type: String, required: true },
  targetType: { type: String, default: '' },
  targetId: { type: String, default: '' },
  summary: { type: String, default: '' },
  metadata: { type: Object, default: {} },
}, { timestamps: { createdAt: true, updatedAt: false } });

schema.index({ createdAt: -1 });
schema.index({ targetType: 1, targetId: 1 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeAuditLog = fiveKConnection.models.FiveKVerdeAuditLog || fiveKConnection.model('FiveKVerdeAuditLog', schema, 'fivek_verde_audit_logs');
