import { FiveKVerdeClub } from '../models/FiveKVerdeClub.mjs';

export function createClubsRepo(ClubModel = FiveKVerdeClub) {
  return {
    list() {
      return ClubModel.find({}).sort({ name: 1 }).lean();
    },
    findByName(name) {
      return ClubModel.findOne({ name: String(name || '').trim() }).lean();
    },
    create(data) {
      return ClubModel.create({
        name: String(data?.name || '').trim(),
        type: ['aficionados', 'atletismo', 'otro'].includes(data?.type) ? data.type : 'aficionados',
        location: String(data?.location || '').trim(),
        website: String(data?.website || '').trim(),
        logoUrl: String(data?.logoUrl || '').trim(),
      });
    },
    update(id, data) {
      const set = {};
      if (data?.name !== undefined) set.name = String(data.name).trim();
      if (data?.type !== undefined && ['aficionados', 'atletismo', 'otro'].includes(data.type)) set.type = data.type;
      if (data?.location !== undefined) set.location = String(data.location).trim();
      if (data?.website !== undefined) set.website = String(data.website).trim();
      if (data?.logoUrl !== undefined) set.logoUrl = String(data.logoUrl).trim();
      return ClubModel.findByIdAndUpdate(id, { $set: set }, { new: true, runValidators: true }).lean();
    },
    delete(id) {
      return ClubModel.findByIdAndDelete(id);
    },
  };
}

export const clubsRepo = createClubsRepo();
