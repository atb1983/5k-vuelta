import { FiveKVerdeClub } from '../models/FiveKVerdeClub.mjs';

const slugify = (s) => String(s || '').trim().toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'club';

export function createClubsRepo(ClubModel = FiveKVerdeClub) {
  return {
    async list(includeInactive = false) {
      const q = includeInactive ? {} : { active: { $ne: false } };
      return ClubModel.find(q).sort({ name: 1 }).lean();
    },
    findByName(name) {
      return ClubModel.findOne({ name: String(name || '').trim() }).lean();
    },
    async create(data) {
      const name = String(data?.name || '').trim();
      let slug = data?.slug ? String(data.slug).trim() : slugify(name);
      // ensure unique slug
      let n = 0;
      while (await ClubModel.findOne({ slug: n ? `${slug}-${n}` : slug }).lean()) { n++; }
      if (n) slug = `${slug}-${n}`;
      return ClubModel.create({
        name,
        slug,
        type: ['running', 'athletics', 'trail', 'other'].includes(data?.type) ? data.type : 'running',
        location: String(data?.location || '').trim(),
        description: String(data?.description || '').trim(),
        website: String(data?.website || '').trim(),
        stravaUrl: String(data?.stravaUrl || '').trim(),
        logoUrl: String(data?.logoUrl || '').trim(),
        active: data?.active !== false,
      });
    },
    async update(id, data) {
      const set = {};
      if (data?.name !== undefined) set.name = String(data.name).trim();
      if (data?.slug !== undefined) set.slug = String(data.slug).trim() || slugify(set.name || '');
      if (data?.type !== undefined && ['running', 'athletics', 'trail', 'other'].includes(data.type)) set.type = data.type;
      if (data?.location !== undefined) set.location = String(data.location).trim();
      if (data?.description !== undefined) set.description = String(data.description).trim();
      if (data?.website !== undefined) set.website = String(data.website).trim();
      if (data?.stravaUrl !== undefined) set.stravaUrl = String(data.stravaUrl).trim();
      if (data?.logoUrl !== undefined) set.logoUrl = String(data.logoUrl).trim();
      if (data?.active !== undefined) set.active = !!data.active;
      return ClubModel.findByIdAndUpdate(id, { $set: set }, { returnDocument: 'after', runValidators: true }).lean();
    },
    delete(id) {
      return ClubModel.findByIdAndDelete(id);
    },
  };
}

export const clubsRepo = createClubsRepo();
