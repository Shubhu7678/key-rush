import mongoose from 'mongoose';
import { ActivityLog } from '../models/ActivityLog.js';

export const KEPT_LOGS = 200;
export const ONLINE_WINDOW_MS = 70_000;
/** Tabs on screen report every 30 seconds. Longer than this without one means the person is away. */
export const AWAY_AFTER_MS = 45_000;

/**
 * Records one event for the admin dashboard, then deletes everything older than the newest 200,
 * so the collection never grows. Never throws: a failed log must not fail the request.
 */
export async function logActivity(type: string, message: string, userId?: string | mongoose.Types.ObjectId | null, detail: { who?: string; wpm?: number } = {}) {
  try {
    await ActivityLog.create({ type, message: message.slice(0, 200), userId: userId ?? undefined, who: detail.who?.slice(0, 80), wpm: detail.wpm === undefined ? undefined : Math.round(detail.wpm) });
    const cutoff = await ActivityLog.find().sort({ createdAt: -1, _id: -1 }).skip(KEPT_LOGS - 1).limit(1).select('createdAt').lean();
    if (cutoff[0]) await ActivityLog.deleteMany({ createdAt: { $lt: cutoff[0].createdAt } });
  } catch (error) {
    console.error('Activity log failed:', error);
  }
}
