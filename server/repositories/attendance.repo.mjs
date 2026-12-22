import { FiveKVerdeAttendanceIntent } from '../models/FiveKVerdeAttendanceIntent.mjs';

export function createAttendanceRepo(Model = FiveKVerdeAttendanceIntent) {
  return {
    listMine(courseSlug, normalizedRunnerId, fromDate) {
      return Model.find({ courseSlug, normalizedRunnerId, date: { $gte: fromDate } })
        .sort({ date: 1, createdAt: 1 }).lean();
    },
    listAllMine(normalizedRunnerId, fromDate) {
      return Model.find({ normalizedRunnerId, date: { $gte: fromDate } }).lean();
    },
    findOtherCourseByRunnerDate(normalizedRunnerId, date, excludeCourseSlug) {
      return Model.findOne({ normalizedRunnerId, date, courseSlug: { $ne: excludeCourseSlug } }).lean();
    },
    findMineOnDate(normalizedRunnerId, date) {
      return Model.findOne({ normalizedRunnerId, date }).lean();
    },
    upsert({ courseSlug, date, runnerId, normalizedRunnerId, displayName }) {
      return Model.findOneAndUpdate(
        { courseSlug, date, normalizedRunnerId },
        { $set: { runnerId, normalizedRunnerId, displayName }, $setOnInsert: { courseSlug, date } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
      );
    },
    deleteMine(courseSlug, date, normalizedRunnerId) {
      return Model.deleteOne({ courseSlug, date, normalizedRunnerId });
    },
    listByDate(courseSlug, date) {
      return Model.find({ courseSlug, date }).lean();
    },
    countAll() {
      return Model.countDocuments({});
    },
    async countByDates(courseSlug, dates) {
      if (!Array.isArray(dates) || !dates.length) return new Map();
      const rows = await Model.aggregate([
        { $match: { courseSlug, date: { $in: dates } } },
        { $group: { _id: '$date', count: { $sum: 1 } } },
      ]);
      return new Map(rows.map((r) => [String(r._id), Number(r.count) || 0]));
    },
  };
}

export const attendanceRepo = createAttendanceRepo();
