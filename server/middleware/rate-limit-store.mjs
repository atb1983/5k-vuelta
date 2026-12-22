import { FiveKVerdeRateLimit } from '../models/FiveKVerdeRateLimit.mjs';

export function createMongoRateLimitStore(Model = FiveKVerdeRateLimit) {
  return {
    async get(key) {
      if (Model?.db && Model.db.readyState !== 1) throw new Error('RATE_LIMIT_STORE_UNAVAILABLE');
      const doc = await Model.findOne({ _id: key }).lean();
      if (!doc) return null;
      return {
        count: Number(doc.count || 0),
        resetAt: doc.resetAt ? new Date(doc.resetAt).getTime() : 0,
      };
    },
    async delete(key) {
      if (Model?.db && Model.db.readyState !== 1) throw new Error('RATE_LIMIT_STORE_UNAVAILABLE');
      return Model.deleteOne({ _id: key });
    },
    async increment(key, { windowMs = 60_000, now = Date.now() } = {}) {
      if (Model?.db && Model.db.readyState !== 1) throw new Error('RATE_LIMIT_STORE_UNAVAILABLE');
      const current = new Date(now);
      const resetAt = new Date(now + windowMs);
      const doc = await Model.findOneAndUpdate(
        { _id: key },
        [
          {
            $set: {
              count: {
                $cond: [
                  { $gt: ['$resetAt', current] },
                  { $add: [{ $ifNull: ['$count', 0] }, 1] },
                  1,
                ],
              },
              resetAt: {
                $cond: [
                  { $gt: ['$resetAt', current] },
                  '$resetAt',
                  resetAt,
                ],
              },
            },
          },
        ],
        { upsert: true, returnDocument: 'after' }
      ).lean();
      return {
        count: Number(doc?.count || 1),
        resetAt: doc?.resetAt ? new Date(doc.resetAt).getTime() : resetAt.getTime(),
      };
    },
    async reset() {
      return Model.deleteMany({});
    },
  };
}

export function createRateLimitStore(env = {}) {
  if (String(env.FIVEK_VERDE_RATE_LIMIT_STORE || '').trim().toLowerCase() !== 'mongo') return null;
  return createMongoRateLimitStore();
}
