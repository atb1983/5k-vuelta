import { FiveKVerdeVolunteerRoster } from '../models/FiveKVerdeVolunteerRoster.mjs';

export function createVolunteerRosterRepo(Model = FiveKVerdeVolunteerRoster) {
  return {
    listFrom(courseSlug, fromDate) {
      return Model.find({
        courseSlug,
        date: { $gte: fromDate },
      }).sort({ date: 1, role: 1, createdAt: 1 }).lean();
    },
    listMineFrom(normalizedRunnerId, fromDate) {
      return Model.find({ normalizedRunnerId, date: { $gte: fromDate } }).sort({ date: 1 }).lean();
    },
    listByDate(courseSlug, date) {
      return Model.find({ courseSlug, date }).lean();
    },
    findMineOnDate(normalizedRunnerId, date) {
      return Model.findOne({ normalizedRunnerId, date }).lean();
    },
    findOnDateOtherCourse(normalizedRunnerId, date, excludeCourseSlug) {
      return Model.findOne({ normalizedRunnerId, date, courseSlug: { $ne: excludeCourseSlug } }).lean();
    },
    findOnDateOtherCourseByName(name, date, excludeCourseSlug) {
      const target = String(name || '').trim().toLowerCase();
      if (!target) return Promise.resolve(null);
      const safeDate = String(date || '').trim();
      const safeExclude = String(excludeCourseSlug || '').trim();
      return Model.find({ date: safeDate, courseSlug: { $ne: safeExclude } }).lean().then((rows) => {
        return rows.find((row) => String(row?.name || '').trim().toLowerCase() === target) || null;
      });
    },
    findDuplicate({ courseSlug, date, role, normalizedRunnerId, name }) {
      const safeCourseSlug = String(courseSlug || '').trim();
      const safeDate = String(date || '').trim();
      const safeRole = String(role || '').trim();
      const safeRunnerId = String(normalizedRunnerId || '').trim().toLowerCase();
      const safeName = safeRunnerId ? '' : String(name || '').trim();
      return Model.findOne({
        courseSlug: safeCourseSlug,
        date: safeDate,
        role: safeRole,
        normalizedRunnerId: safeRunnerId,
        name: safeName,
      }).lean();
    },
    create(entry) {
      return Model.create(entry);
    },
    findById(id) {
      return Model.findById(id).lean();
    },
    deleteById(id) {
      return Model.deleteOne({ _id: id });
    },
    countSimulated() {
      return Model.countDocuments({ simulated: true });
    },
    countAll() {
      return Model.countDocuments({});
    },
    deleteSimulated() {
      return Model.deleteMany({ simulated: true });
    },
  };
}

export const volunteerRosterRepo = createVolunteerRosterRepo();
