import mongoose from 'mongoose';

const playerSchema = new mongoose.Schema({
  /** Shown to the others, and the player's id in every race of this room. */
  id: { type: String, required: true },
  /** Only the player's own browser knows this one. */
  key: { type: String, required: true },
  name: { type: String, required: true },
  userId: { type: String },
  /** When their page last asked about the room. */
  seenAt: { type: Number, required: true },
}, { _id: false });

/** A race between people who have the link. The first one still here can start it, again and again. */
const roomSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  players: { type: [playerSchema], default: [] },
  raceId: { type: String },
  // MongoDB deletes rooms nobody has used for a while.
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
}, { versionKey: false });

export interface RoomPlayer { id: string; key: string; name: string; userId?: string; seenAt: number }
export interface RoomData { _id: string; players: RoomPlayer[]; raceId?: string }
export const Room = mongoose.model('Room', roomSchema);
