import { FiveKVerdeClubVerificationRequest } from '../models/FiveKVerdeClubVerificationRequest.mjs';

export function createClubVerificationRequestsRepo(Model = FiveKVerdeClubVerificationRequest) {
  return {
    listMine(normalizedRunnerId) {
      return Model.find({ normalizedRunnerId }).sort({ createdAt: -1 }).lean();
    },
    listPending() {
      return Model.find({ status: 'pending' }).sort({ createdAt: 1 }).lean();
    },
    findById(id) {
      return Model.findById(id);
    },
    findPendingById(id) {
      return Model.findOne({ _id: id, status: 'pending' }).lean();
    },
    findMineById(id, normalizedRunnerId) {
      return Model.findOne({ _id: id, normalizedRunnerId }).lean();
    },
    deleteMinePending(id, normalizedRunnerId) {
      return Model.deleteOne({ _id: id, normalizedRunnerId, status: 'pending' });
    },
    updatePending(id, data) {
      return Model.findOneAndUpdate(
        { _id: id, status: 'pending' },
        { $set: data },
        { returnDocument: 'after', runValidators: true }
      );
    },
    findMineByKey(normalizedRunnerId, requestKey) {
      return Model.findOne({ normalizedRunnerId, requestKey }).lean();
    },
    findPendingByKey(requestKey) {
      return Model.findOne({ requestKey, status: 'pending' }).lean();
    },
    countPendingByRunner(normalizedRunnerId) {
      return Model.countDocuments({ normalizedRunnerId, status: 'pending' });
    },
    createPending(data) {
      return Model.create({
        ...data,
        requestKey: data.requestKey,
        status: 'pending',
        reviewedByRunnerId: '',
        reviewedAt: null,
        reviewNote: '',
        createdClubId: '',
        createdClubSlug: '',
      });
    },
    async setStatus(id, status, reviewedByRunnerId, reviewNote = '', createdClub = {}) {
      return Model.findOneAndUpdate(
        { _id: id, status: 'pending' },
        {
          $set: {
            status,
            reviewedByRunnerId: reviewedByRunnerId || '',
            reviewedAt: new Date(),
            reviewNote: String(reviewNote || '').trim().slice(0, 500),
            createdClubId: String(createdClub.id || '').trim(),
            createdClubSlug: String(createdClub.slug || '').trim(),
          },
        },
        { returnDocument: 'after' }
      );
    },
  };
}

export const clubVerificationRequestsRepo = createClubVerificationRequestsRepo();
