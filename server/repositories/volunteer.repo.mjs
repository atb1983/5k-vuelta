import { FiveKVerdeVolunteer } from '../models/FiveKVerdeVolunteer.mjs';

export function createVolunteerRepo(Model = FiveKVerdeVolunteer) {
  return {
    list(courseSlug) {
      return Model.find({ courseSlug }).sort({ createdAt: 1, name: 1, runnerId: 1 }).lean();
    },
    findDuplicate({ courseSlug, normalizedRunnerId = '', normalizedName = '' }, excludeId = '') {
      const filter = {
        courseSlug,
        normalizedRunnerId: normalizedRunnerId || '',
        normalizedName: normalizedRunnerId ? '' : (normalizedName || ''),
      };
      if (excludeId) filter._id = { $ne: excludeId };
      return Model.findOne(filter).lean();
    },
    create(entry) {
      return Model.create(entry);
    },
    updateById(id, data) {
      return Model.findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after', runValidators: true }).lean();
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

export const volunteerRepo = createVolunteerRepo();
