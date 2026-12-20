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
      return Model.find({ normalizedRunnerId, date: { $gte: fromDate } }).lean();
    },
    findMineOnDate(normalizedRunnerId, date) {
      return Model.findOne({ normalizedRunnerId, date }).lean();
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
