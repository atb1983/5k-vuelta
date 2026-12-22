import { FiveKVerdeWebPushSub } from '../models/FiveKVerdeWebPushSub.mjs';

export function createWebPushSubsRepo(Model = FiveKVerdeWebPushSub) {
  return {
    upsert({ endpoint, p256dh, auth, normalizedRunnerId, runnerId, platform = 'web' }) {
      return Model.findOneAndUpdate(
        { endpoint },
        { $set: { p256dh, auth, normalizedRunnerId, runnerId, platform } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
      ).lean();
    },
    deleteByEndpoint(endpoint, normalizedRunnerId) {
      return Model.deleteOne({ endpoint, normalizedRunnerId });
    },
    deleteByEndpoints(endpoints) {
      if (!Array.isArray(endpoints) || !endpoints.length) return Promise.resolve({ deletedCount: 0 });
      return Model.deleteMany({ endpoint: { $in: endpoints } });
    },
    listAll() {
      return Model.find({}, { endpoint: 1, p256dh: 1, auth: 1, normalizedRunnerId: 1 }).lean();
    },
    listByRunnerIds(normalizedRunnerIds) {
      if (!Array.isArray(normalizedRunnerIds) || !normalizedRunnerIds.length) return Promise.resolve([]);
      return Model.find({ normalizedRunnerId: { $in: normalizedRunnerIds } }, { endpoint: 1, p256dh: 1, auth: 1, normalizedRunnerId: 1 }).lean();
    },
    countAll() {
      return Model.countDocuments({});
    },
  };
}

export const webPushSubsRepo = createWebPushSubsRepo();
