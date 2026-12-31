import mongoose, { type Types } from 'mongoose';

/** Two players, once per pair. Whoever asked is `from`. */
const friendSchema = new mongoose.Schema({
  /** Both ids, the smaller one first, so the same two people can never be stored twice. */
  _id: { type: String, required: true },
  users: { type: [mongoose.Schema.Types.ObjectId], required: true, index: true },
  from: { type: mongoose.Schema.Types.ObjectId, required: true },
  status: { type: String, enum: ['asked', 'friends', 'declined'], default: 'asked' },
  /** Turned down, and since then taken back by whoever asked. */
  takenBack: { type: Boolean },
  at: { type: Date, default: Date.now },
}, { versionKey: false });

export interface FriendData { _id: string; users: Types.ObjectId[]; from: Types.ObjectId; status: 'asked' | 'friends' | 'declined'; takenBack?: boolean; at: Date }
export const Friend = mongoose.model('Friend', friendSchema);
