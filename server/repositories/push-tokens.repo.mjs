import { FiveKVerdePushToken } from '../models/FiveKVerdePushToken.mjs';

export function createPushTokensRepo(Model = FiveKVerdePushToken) {
  return {
    upsert({ token, normalizedRunnerId, runnerId, platform }) {
      return Model.findOneAndUpdate(
        { token },
        { $set: { normalizedRunnerId, runnerId, platform } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
      ).lean();
    },
    deleteByToken(token, normalizedRunnerId) {
      return Model.deleteOne({ token, normalizedRunnerId });
    },
    deleteByTokens(tokens) {
      if (!Array.isArray(tokens) || !tokens.length) return Promise.resolve({ deletedCount: 0 });
      return Model.deleteMany({ token: { $in: tokens } });
    },
    listAll() {
      return Model.find({}, { token: 1, platform: 1 }).lean();
    },
    listByRunnerIds(normalizedRunnerIds) {
      if (!Array.isArray(normalizedRunnerIds) || !normalizedRunnerIds.length) return Promise.resolve([]);
      return Model.find({ normalizedRunnerId: { $in: normalizedRunnerIds } }).lean();
    },
    countAll() {
      return Model.countDocuments({});
    },
  };
}

export const pushTokensRepo = createPushTokensRepo();
