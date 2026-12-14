import mongoose from 'mongoose';
import { ActivityLog } from '../models/ActivityLog.js';

export const KEPT_LOGS = 20;
export const ONLINE_WINDOW_MS = 70_000;

/**
 * Records one event for the admin dashboard, then deletes everything older than the newest 20,
 * so the collection never grows. Never throws: a failed log must not fail the request.
 */
export async function logActivity(type: string, message: string, userId?: string | mongoose.Types.ObjectId | null) {
  try {
    await ActivityLog.create({ type, message: message.slice(0, 200), userId: userId ?? undefined });
    const cutoff = await ActivityLog.find().sort({ createdAt: -1, _id: -1 }).skip(KEPT_LOGS - 1).limit(1).select('createdAt').lean();
    if (cutoff[0]) await ActivityLog.deleteMany({ createdAt: { $lt: cutoff[0].createdAt } });
  } catch (error) {
    console.error('Activity log failed:', error);
  }
}
