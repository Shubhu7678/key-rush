import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema({
  type: { type: String, required: true },
  message: { type: String, required: true, maxlength: 200 },
  /** Who did it and how fast, kept apart from the sentence so the dashboard can group one person's events. */
  who: { type: String, maxlength: 80 },
  wpm: { type: Number },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now, index: true },
}, { versionKey: false });

export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);
