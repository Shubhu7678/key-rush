import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema({
  type: { type: String, required: true },
  message: { type: String, required: true, maxlength: 200 },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now, index: true },
}, { versionKey: false });

export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);
