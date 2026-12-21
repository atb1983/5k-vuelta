import { FiveKVerdeVolunteerRequest } from '../models/FiveKVerdeVolunteerRequest.mjs';

export function createVolunteerRequestsRepo(Model = FiveKVerdeVolunteerRequest) {
  return {
    listFrom(courseSlug, fromDate) {
      return Model.find({ courseSlug, date: { $gte: fromDate } }).sort({ date: 1, createdAt: 1 }).lean();
    },
    listMine(courseSlug, normalizedRunnerId, fromDate) {
      return Model.find({ courseSlug, normalizedRunnerId, date: { $gte: fromDate } }).sort({ date: 1, createdAt: 1 }).lean();
    },
    listAllMine(normalizedRunnerId, fromDate) {
      return Model.find({ normalizedRunnerId, date: { $gte: fromDate } }).lean();
    },
    findActiveForDate(normalizedRunnerId, date) {
      return Model.findOne({ normalizedRunnerId, date, status: { $in: ['pending', 'accepted'] } }).lean();
    },
    findActiveOtherCourse(normalizedRunnerId, date, excludeCourseSlug) {
      return Model.findOne({ normalizedRunnerId, date, status: { $in: ['pending', 'accepted'] }, courseSlug: { $ne: excludeCourseSlug } }).lean();
    },
    listPending(courseSlug, fromDate) {
      return Model.find({ courseSlug, status: 'pending', date: { $gte: fromDate } }).sort({ date: 1, createdAt: 1 }).lean();
    },
    findById(id) {
      return Model.findById(id);
    },
    upsertPending({ courseSlug, date, runnerId, normalizedRunnerId, displayName, note }) {
      return Model.findOneAndUpdate(
        { courseSlug, date, normalizedRunnerId },
        {
          $set: { runnerId, normalizedRunnerId, displayName, note, status: 'pending', reviewedByRunnerId: '', reviewedAt: null },
          $setOnInsert: { courseSlug, date },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
    },
    async setStatus(id, status, reviewedByRunnerId, reviewNote = '') {
      return Model.findByIdAndUpdate(
        id,
        { $set: { status, reviewedByRunnerId: reviewedByRunnerId || '', reviewedAt: new Date(), reviewNote: String(reviewNote || '').trim().slice(0, 500) } },
        { new: true }
      );
    },
    listActiveByDate(courseSlug, date) {
      return Model.find({ courseSlug, date, status: { $in: ['pending', 'accepted'] } }).lean();
    },
    findMineOne(courseSlug, date, normalizedRunnerId) {
      return Model.findOne({ courseSlug, date, normalizedRunnerId }).lean();
    },
    deleteMine(courseSlug, date, normalizedRunnerId) {
      return Model.deleteOne({ courseSlug, date, normalizedRunnerId, status: { $ne: 'accepted' } });
    },
  };
}

export const volunteerRequestsRepo = createVolunteerRequestsRepo();
