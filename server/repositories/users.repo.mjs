import { FiveKVerdeUser } from '../models/FiveKVerdeUser.mjs';

export function createUsersRepo(Model = FiveKVerdeUser) {
  return {
    findByNormalizedRunnerId(normalizedRunnerId, projection) {
      return Model.findOne({ normalizedRunnerId }, projection).lean();
    },
    findAuthState(normalizedRunnerId) {
      return Model.findOne(
        { normalizedRunnerId },
        { normalizedRunnerId: 1, sessionVersion: 1 }
      ).lean();
    },
    findByNormalizedRunnerIdWithPassword(normalizedRunnerId) {
      return Model.findOne({ normalizedRunnerId }).select('+passwordHash +emailVerificationTokenHash');
    },
    findByEmail(email) {
      const normalized = String(email || '').trim().toLowerCase();
      if (!normalized) return Promise.resolve(null);
      return Model.findOne({ email: normalized }).lean();
    },
    findByVerificationTokenHash(hash) {
      const h = String(hash || '').trim();
      if (!h) return Promise.resolve(null);
      return Model.findOne({ emailVerificationTokenHash: h }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');
    },
    findByGoogleSub(sub) {
      const normalized = String(sub || '').trim();
      if (!normalized) return Promise.resolve(null);
      return Model.findOne({ googleSub: normalized }).lean();
    },
    findByEmailWithPassword(email) {
      const normalized = String(email || '').trim().toLowerCase();
      if (!normalized) return Promise.resolve(null);
      return Model.findOne({ email: normalized }).select('+passwordHash +emailVerificationTokenHash');
    },
    async createUser(data) {
      const doc = await Model.create(data);
      return typeof doc?.toObject === 'function' ? doc.toObject() : doc;
    },
    upsertSimulatedRunner(data) {
      const { runnerId, normalizedRunnerId, passwordHash, ...profile } = data;
      return Model.findOneAndUpdate(
        { normalizedRunnerId, simulated: true },
        {
          $set: profile,
          $setOnInsert: { runnerId, normalizedRunnerId, passwordHash },
        },
        { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true }
      ).lean();
    },
    updateProfile(normalizedRunnerId, update) {
      return Model.findOneAndUpdate(
        { normalizedRunnerId },
        { $set: update },
        { returnDocument: 'after', runValidators: true }
      ).lean();
    },
    setVolunteerAccess(normalizedRunnerId, isVolunteer) {
      return Model.findOneAndUpdate(
        { normalizedRunnerId },
        { $set: { isVolunteer: !!isVolunteer } },
        { returnDocument: 'after' }
      ).lean();
    },
    setRaceDirectorAccess(normalizedRunnerId, isRaceDirector) {
      return Model.findOneAndUpdate(
        { normalizedRunnerId },
        { $set: { isRaceDirector: !!isRaceDirector } },
        { returnDocument: 'after' }
      ).lean();
    },
    setAdminAccess(normalizedRunnerId, isAdmin) {
      return Model.findOneAndUpdate(
        { normalizedRunnerId },
        { $set: { isAdmin: !!isAdmin } },
        { returnDocument: 'after' }
      ).lean();
    },
    findByNormalizedRunnerIds(normalizedRunnerIds, projection) {
      if (!Array.isArray(normalizedRunnerIds) || !normalizedRunnerIds.length) return Promise.resolve([]);
      return Model.find({ normalizedRunnerId: { $in: normalizedRunnerIds } }, projection).lean();
    },
    listAllWithEmail() {
      return Model.find(
        { email: { $type: 'string', $ne: '' } },
        { runnerId: 1, normalizedRunnerId: 1, email: 1, firstName: 1, lastName: 1 }
      ).lean();
    },
    listFieldRunners() {
      return Model.find(
        {},
        { runnerId: 1, firstName: 1, lastName: 1, showFullName: 1, simulated: 1 }
      ).sort({ runnerId: 1 }).lean();
    },
    countUsers() {
      return Model.countDocuments({});
    },
    async getClubMemberStats(clubName) {
      const raw = String(clubName || '').trim();
      if (!raw) return { participants: 0, volunteers: 0 };
      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rows = await Model.aggregate([
        { $match: { simulated: { $ne: true }, club: { $regex: new RegExp(`^\\s*${escaped}\\s*$`, 'i') } } },
        {
          $group: {
            _id: null,
            participants: { $sum: 1 },
            volunteers: {
              $sum: {
                $cond: [
                  { $or: [{ $eq: ['$isVolunteer', true] }, { $gt: ['$volunteerCount', 0] }] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]);
      const row = Array.isArray(rows) ? rows[0] : null;
      return {
        participants: Number(row?.participants) || 0,
        volunteers: Number(row?.volunteers) || 0,
      };
    },
    findForPasswordReset(or) {
      return Model.findOne({
        $or: or,
        email: { $type: 'string', $ne: '' },
      }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');
    },
    findByResetTokenHash(tokenHash) {
      return Model.findOne({
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpiresAt: { $gt: new Date() },
      }).select('+passwordHash +resetPasswordTokenHash +resetPasswordExpiresAt');
    },
    listVolunteerRunnerIds() {
      return Model.find({ isVolunteer: true }, { normalizedRunnerId: 1 }).lean();
    },
    listApprovers() {
      return Model.find(
        { $or: [{ isAdmin: true }, { isRaceDirector: true }] },
        { normalizedRunnerId: 1, runnerId: 1, firstName: 1, lastName: 1, showFullName: 1, email: 1 }
      ).lean();
    },
    listPushDisabledRunnerIds() {
      return Model.find({ pushNotificationsDisabled: true }, { normalizedRunnerId: 1 }).lean();
    },
    setPushNotificationsDisabled(normalizedRunnerId, disabled) {
      return Model.findOneAndUpdate(
        { normalizedRunnerId },
        { $set: { pushNotificationsDisabled: !!disabled } },
        { returnDocument: 'after' }
      ).lean();
    },
    findAllForRecalc() {
      return Model.find({});
    },
    saveUser(user) {
      return user.save();
    },
    deleteSimulatedUsers() {
      return Model.deleteMany({ simulated: true });
    },
    countSimulatedUsers() {
      return Model.countDocuments({ simulated: true });
    },
    countSimulatedVolunteerUsers() {
      return Model.countDocuments({ simulated: true, normalizedRunnerId: /^simv/ });
    },
    deleteSimulatedVolunteerUsers() {
      return Model.deleteMany({ simulated: true, normalizedRunnerId: /^simv/ });
    },
    findByIdsWithEmail(ids) {
      if (!Array.isArray(ids) || !ids.length) return Promise.resolve([]);
      return Model.find({ _id: { $in: ids }, email: { $type: 'string', $ne: '' } }, { runnerId: 1, firstName: 1, lastName: 1, showFullName: 1, email: 1 }).lean();
    },
  };
}

export const usersRepo = createUsersRepo();
