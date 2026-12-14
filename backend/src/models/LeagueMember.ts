import mongoose from 'mongoose';

// One player's place in one week's league group.
const leagueMemberSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  week: { type: String, required: true }, // the Monday the week starts, YYYY-MM-DD (UTC)
  tier: { type: Number, required: true, min: 0, max: 4 },
  group: { type: Number, required: true },
  joinedAt: { type: Date, default: Date.now },
}, { versionKey: false });
leagueMemberSchema.index({ userId: 1, week: 1 }, { unique: true });
leagueMemberSchema.index({ week: 1, tier: 1, group: 1 });

export const LeagueMember = mongoose.model('LeagueMember', leagueMemberSchema);
