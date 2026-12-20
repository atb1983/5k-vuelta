import { FiveKVerdeSimulatedCourse } from '../models/FiveKVerdeSimulatedCourse.mjs';

export function createSimulatedCoursesRepo(Model = FiveKVerdeSimulatedCourse) {
  return {
    list() {
      return Model.find({ simulated: true }).sort({ createdAt: 1 }).lean();
    },
    findBySlug(slug) {
      const clean = String(slug || '').trim().toLowerCase();
      if (!clean) return Promise.resolve(null);
      return Model.findOne({ slug: clean, simulated: true }).lean();
    },
    create(entry) {
      return Model.create(entry);
    },
    deleteAll() {
      return Model.deleteMany({ simulated: true });
    },
  };
}

export const simulatedCoursesRepo = createSimulatedCoursesRepo();
