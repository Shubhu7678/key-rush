import mongoose, { type Types } from 'mongoose';

export interface InviteData {
  _id: string;
  from: Types.ObjectId;
  to: Types.ObjectId;
  fromName: string;
  toName: string;
  /** The sender's best speed when they asked; 0 when they have no runs. */
  fromWpm: number;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAt: number;
  /** When the sender's page last asked for an answer. An invite whose sender has gone is not shown to anyone. */
  seenAt: number;
  answeredAt?: number;
  raceId?: string;
  /** Asked from the results of a race these two just had. */
  rematch?: boolean;
  /** The sender's seat in the race. */
  fromPlayer?: string;
}

const inviteSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  from: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  to: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  fromName: { type: String, required: true },
  toName: { type: String, required: true },
  fromWpm: { type: Number, default: 0 },
  status: { type: String, enum: ['pending', 'accepted', 'declined', 'cancelled'], default: 'pending' },
  createdAt: { type: Number, required: true },
  seenAt: { type: Number, required: true },
  answeredAt: { type: Number },
  raceId: { type: String },
  rematch: { type: Boolean },
  fromPlayer: { type: String },
  // MongoDB deletes old invites on its own.
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
}, { versionKey: false });

export const RaceInvite = mongoose.model('RaceInvite', inviteSchema);
