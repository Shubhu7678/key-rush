import mongoose from 'mongoose';

/**
 * Which runs a browser has already handed in. A run is sent again when its answer never arrived, and by then
 * it may have been saved, so each one carries an id. MongoDB forgets them long after a browser stops trying.
 */
const savedRunSchema = new mongoose.Schema({
  /** The player's id and the run's own id. */
  _id: { type: String, required: true },
  saved: { type: Boolean, default: false },
  at: { type: Date, required: true, expires: 60 * 86400 },
}, { versionKey: false });

export const SavedRun = mongoose.model('SavedRun', savedRunSchema);
