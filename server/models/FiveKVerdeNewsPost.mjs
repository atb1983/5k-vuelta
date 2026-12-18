import mongoose from 'mongoose';
import { getFiveKConnection } from '../db.mjs';

const schema = new mongoose.Schema({
  courseSlug: { type: String, default: 'ciudad-real-playa-park', trim: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  body: { type: String, default: '', trim: true, maxlength: 20000 },
  kind: { type: String, enum: ['report', 'notice'], default: 'notice' },
  source: { type: String, enum: ['manual', 'event_status'], default: 'manual' },
  eventDate: { type: String, default: '' },
  editionNumber: { type: Number, default: null, min: 1 },
  published: { type: Boolean, default: true },
  publishedAt: { type: Date, default: Date.now },
  authorRunnerId: { type: String, default: '' },
}, { timestamps: true });

schema.index({ published: 1, publishedAt: -1 });
schema.index({ editionNumber: 1, kind: 1 });

const fiveKConnection = getFiveKConnection();
export const FiveKVerdeNewsPost = fiveKConnection.models.FiveKVerdeNewsPost || fiveKConnection.model('FiveKVerdeNewsPost', schema, 'fivek_verde_news_posts');
