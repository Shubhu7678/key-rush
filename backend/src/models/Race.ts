import mongoose from 'mongoose';

const racerSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  isBot: { type: Boolean, required: true },
  progress: { type: Number, default: 0 },
  mistakes: { type: Number, default: 0 },
  wpm: { type: Number, default: 0 },
  finishedAt: { type: Number, default: null },
  botWpm: { type: Number },
  joinedAt: { type: Number, required: true },
  // Set for players with an account, so they can be asked for a rematch. Never sent to anyone.
  userId: { type: String },
}, { _id: false });

/**
 * A race lives in MongoDB, not in server memory: on Vercel every request can land on a different
 * instance, and an in-memory race made the next poll fail with "Race not found".
 */
const raceSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sentence: { type: String, required: true },
  createdAt: { type: Number, required: true },
  // The speed of whoever opened the race, and whether they are new to racing: bots are chosen to match.
  pace: { type: Number, default: 0 },
  gentle: { type: Boolean, default: false },
  // Null while the race waits for a second player; set to the moment typing opens.
  startedAt: { type: Number, default: null },
  racers: { type: [racerSchema], default: [] },
  // MongoDB deletes finished and abandoned races on its own.
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
}, { versionKey: false });

raceSchema.index({ startedAt: 1, createdAt: 1 });

export interface RacerData {
  id: string;
  name: string;
  isBot: boolean;
  progress: number;
  mistakes: number;
  wpm: number;
  finishedAt: number | null;
  botWpm?: number;
  joinedAt: number;
  userId?: string;
}

export interface RaceData {
  _id: string;
  sentence: string;
  createdAt: number;
  pace?: number;
  gentle?: boolean;
  startedAt: number | null;
  racers: RacerData[];
}

export const RaceModel = mongoose.model('Race', raceSchema);
