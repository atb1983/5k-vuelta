import { FiveKVerdeEvent } from '../models/FiveKVerdeEvent.mjs';

const DEFAULT_COURSE = 'ciudad-real-playa-park';
const normCourse = (v) => String(v || DEFAULT_COURSE).trim().toLowerCase() || DEFAULT_COURSE;
const scoped = (courseSlug, extra = {}) => (courseSlug ? { courseSlug: normCourse(courseSlug), ...extra } : { ...extra });
const PUBLIC_STATUS = { $in: ['published', 'corrected'] };
const scopedPublic = (courseSlug, extra = {}) => scoped(courseSlug, { status: PUBLIC_STATUS, ...extra });

const EVENT_LIST_PROJECTION = {
  editionNumber: 1,
  courseSlug: 1,
  date: 1,
  timezone: 1,
  locationName: 1,
  distanceKm: 1,
  volunteersCount: 1,
  publicStatus: 1,
  publicStatusMessage: 1,
  simulated: 1,
  finishers: 1,
};

export function createEventsRepo(Model = FiveKVerdeEvent) {
  return {
    findLatestLean(courseSlug = '') {
      return Model.findOne(scopedPublic(courseSlug)).sort({ date: -1, editionNumber: -1 }).lean();
    },
    findLatestSummaryLean(courseSlug = '') {
      return Model.findOne(scopedPublic(courseSlug), EVENT_LIST_PROJECTION).sort({ date: -1, editionNumber: -1 }).lean();
    },
    countEvents(courseSlug = '') {
      return Model.countDocuments(scopedPublic(courseSlug));
    },
    findAllTimeSeconds(courseSlug = '') {
      return Model.find(scopedPublic(courseSlug), { 'finishers.timeSeconds': 1 }).lean();
    },
    async getSummaryStats(courseSlug = '') {
      const [agg] = await Model.aggregate([
        { $match: scopedPublic(courseSlug) },
        { $project: { finishers: { $ifNull: ['$finishers', []] } } },
        {
          $project: {
            finishersCount: { $size: '$finishers' },
            recordSeconds: {
              $min: {
                $map: {
                  input: {
                    $filter: {
                      input: '$finishers',
                      as: 'f',
                      cond: { $isNumber: '$$f.timeSeconds' },
                    },
                  },
                  as: 'f',
                  in: '$$f.timeSeconds',
                },
              },
            },
          },
        },
        {
          $group: {
            _id: null,
            totalFinishes: { $sum: '$finishersCount' },
            recordSeconds: { $min: '$recordSeconds' },
          },
        },
      ]);
      return {
        totalFinishes: Number(agg?.totalFinishes) || 0,
        recordSeconds: typeof agg?.recordSeconds === 'number' && Number.isFinite(agg.recordSeconds) ? agg.recordSeconds : null,
      };
    },
    listEventsLean(courseSlug = '') {
      return Model.find(scopedPublic(courseSlug), EVENT_LIST_PROJECTION).sort({ editionNumber: -1, date: -1 }).lean();
    },
    findByDateRange(start, end, courseSlug = '') {
      return Model.findOne(scopedPublic(courseSlug, { date: { $gte: start, $lte: end } })).lean();
    },
    findAnyByDateRange(start, end, courseSlug = '') {
      return Model.findOne(scoped(courseSlug, { date: { $gte: start, $lte: end } })).lean();
    },
    findByEditionNumber(editionNumber, courseSlug = '') {
      const q = { editionNumber };
      if (courseSlug) q.courseSlug = normCourse(courseSlug);
      return Model.findOne(q);
    },
    findByEditionNumberLean(editionNumber, courseSlug = '') {
      const q = { editionNumber };
      if (courseSlug) q.courseSlug = normCourse(courseSlug);
      return Model.findOne(q).lean();
    },
    findPublishedByEditionNumberLean(editionNumber, courseSlug = '') {
      const q = { editionNumber, status: PUBLIC_STATUS };
      if (courseSlug) q.courseSlug = normCourse(courseSlug);
      return Model.findOne(q).lean();
    },
    findPendingByEditionNumber(editionNumber, courseSlug = '') {
      const q = { editionNumber, status: 'pending_review' };
      if (courseSlug) q.courseSlug = normCourse(courseSlug);
      return Model.findOne(q);
    },
    listPendingByEditionNumber(editionNumber) {
      return Model.find({ editionNumber, status: 'pending_review' }).lean();
    },
    listPendingLean(courseSlug = '') {
      return Model.find(scoped(courseSlug, { status: 'pending_review' })).sort({ updatedAt: -1, date: -1 }).lean();
    },
    listDiscardedLean(courseSlug = '') {
      return Model.find(scoped(courseSlug, { status: 'discarded' })).sort({ date: -1, editionNumber: -1 }).lean();
    },
    findByDraftId(draftId) {
      return Model.findOne({ draftId });
    },
    findByFinisherUser(userId) {
      return Model.find(
        { status: PUBLIC_STATUS, 'finishers.user': userId },
        { editionNumber: 1, date: 1, courseSlug: 1, locationName: 1, distanceKm: 1, finishers: 1 }
      ).sort({ date: -1 }).lean();
    },
    findRunnerOnDate({ normalizedRunnerId = '', userId = null, date = '' } = {}) {
      const d = new Date(String(date || '') + 'T00:00:00Z');
      if (Number.isNaN(d.getTime())) return Promise.resolve(null);
      const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
      const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
      const safe = String(normalizedRunnerId || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const or = [];
      if (safe) or.push({ 'finishers.runnerIdSnapshot': new RegExp(`^${safe}$`, 'i') });
      if (userId) or.push({ 'finishers.user': userId });
      if (!or.length) return Promise.resolve(null);
      return Model.findOne({
        date: { $gte: start, $lte: end },
        status: { $in: ['pending_review', 'published', 'corrected'] },
        $or: or,
      }).lean();
    },
    findByVolunteerRunnerId(runnerId) {
      const safe = String(runnerId || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!safe) return Promise.resolve([]);
      return Model.find(
        { status: PUBLIC_STATUS, 'volunteers.runnerId': new RegExp(`^${safe}$`, 'i') },
        { editionNumber: 1, date: 1, courseSlug: 1, locationName: 1, volunteers: 1 }
      ).sort({ date: -1 }).lean();
    },
    async createEvent(data) {
      return Model.create(data);
    },
    findAllForRecalc(courseSlug = '') {
      return Model.find(scopedPublic(courseSlug)).sort({ date: 1, editionNumber: 1 });
    },
    saveEvent(event) {
      return event.save();
    },
    deleteByEditionNumber(editionNumber, courseSlug = '') {
      const q = { editionNumber };
      if (courseSlug) q.courseSlug = normCourse(courseSlug);
      return Model.findOneAndDelete(q);
    },
    countSimulatedByCourse(courseSlug) {
      return Model.countDocuments(scoped(courseSlug, { simulated: true }));
    },
    deleteSimulatedByCourse(courseSlug) {
      return Model.deleteMany(scoped(courseSlug, { simulated: true }));
    },
  };
}

export const eventsRepo = createEventsRepo();
