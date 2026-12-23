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
    createPending({ courseSlug, date, runnerId, normalizedRunnerId, displayName, note }) {
      return Model.create({
        courseSlug,
        date,
        runnerId,
        normalizedRunnerId,
        displayName,
        note: String(note || '').trim().slice(0, 280),
        status: 'pending',
      });
    },
    async setStatus(id, status, reviewedByRunnerId, reviewNote = '') {
      return Model.findOneAndUpdate(
        { _id: id, status: 'pending' },
        { $set: { status, reviewedByRunnerId: reviewedByRunnerId || '', reviewedAt: new Date(), reviewNote: String(reviewNote || '').trim().slice(0, 500) } },
        { returnDocument: 'after' }
      );
    },
    listActiveByDate(courseSlug, date) {
      return Model.find({ courseSlug, date, status: { $in: ['pending', 'accepted'] } }).lean();
    },
    findMineOne(courseSlug, date, normalizedRunnerId) {
      return Model.findOne({ courseSlug, date, normalizedRunnerId }).lean();
    },
    deleteMine(courseSlug, date, normalizedRunnerId) {
      return Model.deleteOne({ courseSlug, date, normalizedRunnerId, status: 'pending' });
    },
    deleteMineAny(courseSlug, date, normalizedRunnerId) {
      return Model.deleteOne({ courseSlug, date, normalizedRunnerId });
    },
  };
}

export const volunteerRequestsRepo = createVolunteerRequestsRepo();
