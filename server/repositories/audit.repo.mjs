import { FiveKVerdeAuditLog } from '../models/FiveKVerdeAuditLog.mjs';

export function createAuditRepo(Model = FiveKVerdeAuditLog) {
  return {
    createLog(entry) {
      return Model.create(entry);
    },
    listRecent(limit = 50) {
      const bounded = Math.max(1, Math.min(100, Number(limit) || 50));
      return Model.find({}).sort({ createdAt: -1 }).limit(bounded).lean();
    },
    listEventStatusHistory({ courseSlug = '', limit = 50 } = {}) {
      const bounded = Math.max(1, Math.min(100, Number(limit) || 50));
      const filter = { action: 'event.status_change', targetType: 'event_status' };
      if (courseSlug) filter['metadata.courseSlug'] = courseSlug;
      return Model.find(filter).sort({ createdAt: -1 }).limit(bounded).lean();
    },
    deleteEventStatusHistoryById(id) {
      return Model.deleteOne({ _id: id, action: 'event.status_change', targetType: 'event_status' });
    },
    countAll() {
      return Model.countDocuments({});
    },
    pruneOlderThan(days = 180, now = new Date()) {
      const numeric = Number(days);
      const bounded = Number.isFinite(numeric) ? Math.max(1, Math.min(3650, Math.trunc(numeric))) : 180;
      const cutoff = new Date(now.getTime() - bounded * 24 * 60 * 60 * 1000);
      return Model.deleteMany({ createdAt: { $lt: cutoff } });
    },
  };
}

export const auditRepo = createAuditRepo();
