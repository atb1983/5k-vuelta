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
    findMineOnDate(normalizedRunnerId, date) {
      return Model.findOne({ normalizedRunnerId, date }).lean();
    },
    findOnDateOtherCourse(normalizedRunnerId, date, excludeCourseSlug) {
      return Model.findOne({ normalizedRunnerId, date, courseSlug: { $ne: excludeCourseSlug } }).lean();
    },
    findOnDateOtherCourseByName(name, date, excludeCourseSlug) {
      const safe = String(name || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!safe) return Promise.resolve(null);
      return Model.findOne({ name: new RegExp(`^${safe}$`, 'i'), date, courseSlug: { $ne: excludeCourseSlug } }).lean();
    },
    findDuplicate({ courseSlug, date, role, normalizedRunnerId, name }) {
      return Model.findOne({
        courseSlug,
        date,
        role,
        normalizedRunnerId: normalizedRunnerId || '',
        name: normalizedRunnerId ? '' : (name || ''),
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
    deleteSimulated() {
      return Model.deleteMany({ simulated: true });
    },
  };
}

export const volunteerRosterRepo = createVolunteerRosterRepo();
