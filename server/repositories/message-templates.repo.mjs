import { FiveKVerdeMessageTemplate } from '../models/FiveKVerdeMessageTemplate.mjs';

function clean(v, max = 10000) {
  return String(v == null ? '' : v).trim().slice(0, max);
}

export function createMessageTemplatesRepo(Model = FiveKVerdeMessageTemplate) {
  return {
    async listAll() {
      const rows = await Model.find({}).sort({ key: 1 }).lean();
      return rows.map((r) => ({
        key: r.key,
        channel: r.channel,
        subject: r.subject || '',
        title: r.title || '',
        body: r.body || '',
        enabled: r.enabled !== false,
        fallbackEmail: r.fallbackEmail === true,
        updatedByRunnerId: r.updatedByRunnerId || '',
        updatedAt: r.updatedAt || null,
      }));
    },
    async getByKey(key) {
      return Model.findOne({ key: clean(key, 120) }).lean();
    },
    async upsert(key, patch = {}) {
      const k = clean(key, 120);
      const set = { updatedByRunnerId: clean(patch.updatedByRunnerId, 80) };
      if (patch.subject !== undefined) set.subject = clean(patch.subject, 200);
      if (patch.title !== undefined) set.title = clean(patch.title, 200);
      if (patch.body !== undefined) set.body = clean(patch.body, 10000);
      if (patch.enabled !== undefined) set.enabled = !!patch.enabled;
      if (patch.fallbackEmail !== undefined) set.fallbackEmail = !!patch.fallbackEmail;
      if (patch.channel !== undefined) set.channel = clean(patch.channel, 20);
      return Model.findOneAndUpdate(
        { key: k },
        { $set: set, $setOnInsert: { key: k } },
        { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true }
      ).lean();
    },
    async deleteByKey(key) {
      return Model.findOneAndDelete({ key: clean(key, 120) }).lean();
    },
  };
}

export const messageTemplatesRepo = createMessageTemplatesRepo();
