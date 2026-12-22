import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80, unique: true },
  type: { type: String, enum: ['aficionados', 'atletismo', 'otro'], default: 'aficionados' },
  location: { type: String, default: '', trim: true, maxlength: 120 },
  website: { type: String, default: '', trim: true, maxlength: 254 },
  logoUrl: { type: String, default: '', trim: true, maxlength: 500 },
}, { timestamps: true });


const fiveKConnection = getFiveKConnection();
export const FiveKVerdeClub = fiveKConnection.models.FiveKVerdeClub || fiveKConnection.model('FiveKVerdeClub', schema, 'fivek_verde_clubs');
