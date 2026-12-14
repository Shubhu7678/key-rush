import { Router } from 'express';
import mongoose from 'mongoose';
import { dailyPassage, dayKey } from '../lib/daily.js';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { PracticeSession } from '../models/PracticeSession.js';
import { User } from '../models/User.js';

const router = Router();
const SHOWN = 20;

router.get('/', optionalAuth, async (request: AuthRequest, response) => {
  const now = new Date();
  const date = dayKey(now);
  // Each player's best attempt today.
  const bests: Array<{ _id: mongoose.Types.ObjectId; wpm: number; accuracy: number }> = await PracticeSession.aggregate([
    { $match: { dailyDate: date } },
    { $sort: { wpm: -1, accuracy: -1, createdAt: 1 } },
    { $group: { _id: '$userId', wpm: { $first: '$wpm' }, accuracy: { $first: '$accuracy' }, at: { $first: '$createdAt' } } },
    { $sort: { wpm: -1, accuracy: -1, at: 1 } },
  ]);
  const top = bests.slice(0, SHOWN);
  const users = await User.find({ _id: { $in: top.map((row) => row._id) } }).select('name username country').lean();
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const myIndex = request.userId ? bests.findIndex((row) => String(row._id) === request.userId) : -1;

  let streak = 0;
  if (request.userId) {
    const days = new Set<string>(await PracticeSession.distinct('dailyDate', { userId: request.userId, dailyDate: { $ne: null } }));
    let cursor = new Date(`${date}T00:00:00.000Z`);
    if (!days.has(date)) cursor = new Date(cursor.getTime() - 86400000);
    while (days.has(dayKey(cursor))) {
      streak += 1;
      cursor = new Date(cursor.getTime() - 86400000);
    }
  }

  // Your best speed on each of the last 7 days (null where you didn't play).
  const weekDays = Array.from({ length: 7 }, (_, index) => dayKey(new Date(Date.parse(`${date}T00:00:00.000Z`) - (6 - index) * 86400000)));
  const mine: Array<{ _id: string; wpm: number }> = request.userId ? await PracticeSession.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(request.userId), dailyDate: { $in: weekDays } } },
    { $group: { _id: '$dailyDate', wpm: { $max: '$wpm' } } },
  ]) : [];
  const byDay = new Map(mine.map((row) => [row._id, row.wpm]));

  return response.json({
    week: weekDays.map((day) => ({ date: day, wpm: byDay.get(day) ?? null })),
    date,
    passage: dailyPassage(date),
    endsInSeconds: Math.ceil((Date.parse(`${date}T00:00:00.000Z`) + 86400000 - now.getTime()) / 1000),
    players: bests.length,
    streak,
    you: myIndex >= 0 ? { rank: myIndex + 1, wpm: bests[myIndex].wpm, accuracy: bests[myIndex].accuracy } : null,
    rows: top.map((row, index) => {
      const user = byId.get(String(row._id));
      return { rank: index + 1, name: user?.name ?? 'Typist', username: user?.username ?? null, country: user?.country ?? null, wpm: row.wpm, accuracy: row.accuracy, isYou: String(row._id) === request.userId };
    }),
  });
});

export default router;
