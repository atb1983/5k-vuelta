import { FiveKVerdeAuditLog } from '../models/FiveKVerdeAuditLog.mjs';

// Unified communication-history categories. The audit log stays the single
// source of truth; these groups decide which actions appear in each filter.
export const COMMUNICATION_ACTION_GROUPS = Object.freeze({
  news: Object.freeze(['news.create', 'news.update', 'news.delete', 'news.generate_report', 'news.update_report']),
  status: Object.freeze(['event.status_change']),
  push: Object.freeze(['admin.notify_push']),
  email: Object.freeze(['admin.notify_email', 'event.notify_results']),
});

export const COMMUNICATION_CATEGORIES = Object.freeze(Object.keys(COMMUNICATION_ACTION_GROUPS));

export const COMMUNICATION_ACTIONS = Object.freeze(
  [...new Set(Object.values(COMMUNICATION_ACTION_GROUPS).flat())]
);

export function communicationCategoryFor(action) {
  const name = String(action || '');
  for (const [category, actions] of Object.entries(COMMUNICATION_ACTION_GROUPS)) {
    if (actions.includes(name)) return category;
  }
  return null;
}

export function createAuditRepo(Model = FiveKVerdeAuditLog) {
  return {
    createLog(entry) {
      return Model.create(entry);
    },
    listRecent(limit = 50) {
      const bounded = Math.max(1, Math.min(100, Number(limit) || 50));
      return Model.find({}).sort({ createdAt: -1 }).limit(bounded).lean();
    },
    // Unified communication history: news, status changes, push and email
    // sends in one query. Returns up to limit+1 rows so callers can detect
    // whether another page exists.
    listCommunicationHistory({ categories = [], limit = 50, before = null } = {}) {
      const bounded = Math.max(1, Math.min(100, Number(limit) || 50));
      const allowed = Array.isArray(categories) && categories.length
        ? categories.filter((c) => Object.prototype.hasOwnProperty.call(COMMUNICATION_ACTION_GROUPS, c))
        : COMMUNICATION_CATEGORIES;
      const actions = [...new Set(allowed.flatMap((c) => COMMUNICATION_ACTION_GROUPS[c]))];
      const filter = { action: { $in: actions } };
      if (before) {
        const date = new Date(before);
        if (!Number.isNaN(date.getTime())) filter.createdAt = { $lt: date };
      }
      return Model.find(filter).sort({ createdAt: -1, _id: -1 }).limit(bounded + 1).lean();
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
