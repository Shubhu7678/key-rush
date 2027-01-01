import mongoose from 'mongoose';

/** What the calls are for: the first part of the address. Anything else is counted as 'other'. */
export const CALL_KINDS = ['auth', 'sessions', 'races', 'rooms', 'invites', 'presence', 'friends', 'daily', 'leagues', 'public', 'challenges', 'certificates', 'guests', 'admin', 'errors', 'other'] as const;
export type CallKind = (typeof CALL_KINDS)[number];

/** How many calls one person made on one day. Only numbers: never what was asked or sent. */
const apiUsageSchema = new mongoose.Schema({
  /** The day (UTC) and the account, or 'guests' for everyone without one. */
  _id: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, index: true },
  total: { type: Number, default: 0 },
  /** Turned away for asking too often. */
  refused: { type: Number, default: 0 },
  kinds: { type: Map, of: Number, default: {} },
  // Gone by itself after 30 days.
  day: { type: Date, required: true, expires: 30 * 86400 },
}, { versionKey: false });

export const ApiUsage = mongoose.model('ApiUsage', apiUsageSchema);
