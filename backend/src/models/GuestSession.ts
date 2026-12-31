import mongoose from 'mongoose';

const KEPT_DAYS = 90;

/** A game played without an account. Kept apart from PracticeSession so it never reaches leaderboards. */
const guestSessionSchema = new mongoose.Schema({
  // The random id the browser already uses for the online count. It names a browser, not a person.
  clientId: { type: String, required: true, index: true },
  lessonId: { type: String, required: true, maxlength: 60 },
  mode: { type: String, enum: ['lesson', 'time', 'words', 'quote', 'race', 'daily', 'exam', 'own'], required: true },
  timeLimitSeconds: { type: Number, min: 0, default: 0 },
  wordCount: { type: Number, min: 0, default: 0 },
  wpm: { type: Number, required: true, min: 0, max: 500 },
  accuracy: { type: Number, required: true, min: 0, max: 100 },
  durationSeconds: { type: Number, required: true, min: 0 },
  country: { type: String, maxlength: 2 },
  city: { type: String, maxlength: 60 },
  device: { type: String, maxlength: 20 },
  browser: { type: String, maxlength: 20 },
  // MongoDB deletes these on its own after 90 days, so anonymous traffic can't grow without end.
  createdAt: { type: Date, default: Date.now, expires: KEPT_DAYS * 86400 },
}, { versionKey: false });

export const GuestSession = mongoose.model('GuestSession', guestSessionSchema);
