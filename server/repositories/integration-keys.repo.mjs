import { FiveKVerdeIntegrationKey } from '../models/FiveKVerdeIntegrationKey.mjs';

function publicKey(doc) {
  if (!doc) return null;
  return {
    id: String(doc.keyId || ''),
    label: doc.label || '',
    keyPrefix: doc.keyPrefix || '',
    keyMasked: doc.keyMasked || '',
    active: doc.active !== false,
    createdAt: doc.createdAt || null,
    lastUsedAt: doc.lastUsedAt || null,
    requestCount: Number(doc.requestCount) || 0,
    revokedAt: doc.revokedAt || null,
  };
}

export function createIntegrationKeysRepo(Model = FiveKVerdeIntegrationKey) {
  return {
    async list() {
      const rows = await Model.find({}).sort({ createdAt: -1 }).limit(50).lean();
      return (rows || []).map(publicKey);
    },
    async countActive() {
      return Model.countDocuments({ active: true });
    },
    async countAll() {
      return Model.countDocuments({});
    },
    async create(doc) {
      const created = await Model.create(doc);
      const row = typeof created?.toObject === 'function' ? created.toObject() : created;
      return publicKey(row);
    },
    async revoke(keyId) {
      const updated = await Model.findOneAndUpdate(
        { keyId, active: true },
        { $set: { active: false, revokedAt: new Date() } },
        { new: true }
      ).lean();
      return publicKey(updated);
    },
    async remove(keyId) {
      const doc = await Model.findOne({ keyId, active: false }).lean();
      if (!doc) return null;
      await Model.deleteOne({ keyId, active: false });
      return publicKey(doc);
    },
    findActiveByHash(keyHash) {
      return Model.findOne({ keyHash, active: true }).lean();
    },
    findActiveByLabel(label) {
      const escaped = String(label || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!escaped) return Promise.resolve(null);
      return Model.findOne({ active: true, label: { $regex: `^${escaped}$`, $options: 'i' } }).lean();
    },
    touch(keyId) {
      return Model.updateOne(
        { keyId },
        { $set: { lastUsedAt: new Date() }, $inc: { requestCount: 1 } }
      );
    },
  };
}

export const integrationKeysRepo = createIntegrationKeysRepo();
