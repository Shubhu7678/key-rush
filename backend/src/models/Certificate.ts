import mongoose from 'mongoose';

/** A result worth showing. Copied from the run, because runs are deleted after a while and these are not. */
const certificateSchema = new mongoose.Schema({
  /** The code in the link. */
  _id: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  sessionId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  /** The name at the time, as on paper. */
  name: { type: String, required: true, maxlength: 60 },
  lessonId: { type: String, required: true },
  seconds: { type: Number, required: true },
  wpm: { type: Number, required: true },
  accuracy: { type: Number, required: true },
  playedAt: { type: Date, required: true },
}, { versionKey: false });

export const Certificate = mongoose.model('Certificate', certificateSchema);
