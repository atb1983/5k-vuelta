import { FiveKVerdeNewsPost } from '../models/FiveKVerdeNewsPost.mjs';
import { FiveKVerdeSiteStatus } from '../models/FiveKVerdeSiteStatus.mjs';

const DEFAULT_COURSE = 'ciudad-real-playa-park';
const normCourse = (v) => String(v || DEFAULT_COURSE).trim().toLowerCase() || DEFAULT_COURSE;

export function createNewsRepo(PostModel = FiveKVerdeNewsPost, StatusModel = FiveKVerdeSiteStatus) {
  return {
    listPublished(limit = 30, courseSlug = '') {
      const q = { published: true };
      if (courseSlug) q.courseSlug = normCourse(courseSlug);
      return PostModel.find(q).sort({ publishedAt: -1, createdAt: -1 }).limit(limit).lean();
    },
    createPost(data) {
      return PostModel.create({ ...data, courseSlug: normCourse(data.courseSlug) });
    },
    findReportForEvent(editionNumber, courseSlug = DEFAULT_COURSE) {
      return PostModel.findOne({ kind: 'report', editionNumber: Number(editionNumber), courseSlug: normCourse(courseSlug) }).sort({ publishedAt: -1, createdAt: -1 }).lean();
    },
    updatePost(id, data) {
      return PostModel.findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after', runValidators: true }).lean();
    },
    deletePost(id) {
      return PostModel.findByIdAndDelete(id);
    },
    getStatus(courseSlug = DEFAULT_COURSE) {
      return StatusModel.findOne({ key: 'event_status', courseSlug: normCourse(courseSlug) }).lean();
    },
    upsertStatus({ state, message, updatedByRunnerId, courseSlug = DEFAULT_COURSE }) {
      const slug = normCourse(courseSlug);
      return StatusModel.findOneAndUpdate(
        { key: 'event_status', courseSlug: slug },
        { $set: { state, message: message || '', updatedByRunnerId: updatedByRunnerId || '', courseSlug: slug }, $setOnInsert: { key: 'event_status' } },
        { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true }
      ).lean();
    },
  };
}

export const newsRepo = createNewsRepo();
