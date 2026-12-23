import { Router } from 'express';
import mongoose from 'mongoose';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { bestRuns, rankingsFor, RANKED_TESTS } from '../lib/leaderboard.js';
import { PracticeSession } from '../models/PracticeSession.js';
import { User } from '../models/User.js';

const router = Router();

// Public profile: only what a typist would show off. Never the email address.
router.get('/users/:username', async (request, response) => {
  const user = await User.findOne({ username: String(request.params.username).toLowerCase() }).select('name username country createdAt').lean();
  if (!user) return response.status(404).json({ message: 'No typist with that username.' });
  const userId = user._id as mongoose.Types.ObjectId;
  const [summary] = await PracticeSession.aggregate([
    { $match: { userId } },
    { $group: { _id: null, gamesPlayed: { $sum: 1 }, totalDurationSeconds: { $sum: '$durationSeconds' }, averageWpm: { $avg: '$wpm' }, bestWpm: { $max: '$wpm' }, averageAccuracy: { $avg: '$accuracy' }, totalXp: { $sum: { $ifNull: ['$xpEarned', 0] } } } },
  ]);
  const modeRecords = await PracticeSession.aggregate([
    { $match: { userId, lessonId: { $not: /^lesson-/ }, mode: { $in: ['time', 'words'] } } },
    { $sort: { wpm: -1, accuracy: -1 } },
    {
      $group: {
        _id: { mode: '$mode', target: { $cond: [{ $eq: ['$mode', 'time'] }, '$timeLimitSeconds', '$wordCount'] } },
        runs: { $sum: 1 }, averageWpm: { $avg: '$wpm' }, bestWpm: { $max: '$wpm' }, bestAccuracy: { $first: '$accuracy' }, bestAt: { $first: '$createdAt' }, averageAccuracy: { $avg: '$accuracy' },
      },
    },
  ]);
  const [raceWins, races] = await Promise.all([
    PracticeSession.countDocuments({ userId, mode: 'race', racePlace: 1 }),
    PracticeSession.countDocuments({ userId, mode: 'race' }),
  ]);
  const rankings = await rankingsFor(userId);
  return response.json({
    profile: {
      name: user.name,
      username: user.username,
      country: user.country ?? null,
      joinedAt: user.createdAt,
      gamesPlayed: summary?.gamesPlayed ?? 0,
      totalDurationSeconds: summary?.totalDurationSeconds ?? 0,
      averageWpm: Math.round((summary?.averageWpm ?? 0) * 100) / 100,
      bestWpm: summary?.bestWpm ?? 0,
      averageAccuracy: Math.round((summary?.averageAccuracy ?? 0) * 10) / 10,
      totalXp: summary?.totalXp ?? 0,
      raceWins,
      // Wins mean little without the races they came from, so the page shows both.
      races,
      modeRecords: modeRecords.map((record) => ({
        mode: record._id.mode,
        target: record._id.target,
        runs: record.runs,
        averageWpm: Math.round(record.averageWpm * 100) / 100,
        bestWpm: record.bestWpm,
        bestAccuracy: record.bestAccuracy,
        bestAt: record.bestAt,
        averageAccuracy: Math.round(record.averageAccuracy * 10) / 10,
      })),
      rankings: rankings.tests,
    },
  });
});

const PAGE_SIZE = 50;

router.get('/leaderboard', optionalAuth, async (request: AuthRequest, response) => {
  const seconds = Number(request.query.seconds);
  if (!RANKED_TESTS.includes(seconds as never)) return response.status(400).json({ message: 'Pick a 15, 30 or 60 second test.' });
  const country = typeof request.query.country === 'string' && /^[A-Za-z]{2}$/.test(request.query.country) ? request.query.country.toUpperCase() : null;
  const period = request.query.period === 'week' ? 'week' : 'all';
  const since = period === 'week' ? new Date(Date.now() - 7 * 86400000) : undefined;

  let runs = await bestRuns(seconds, since);
  if (country) {
    const ids = new Set((await User.find({ country }).select('_id').lean()).map((user) => String(user._id)));
    runs = runs.filter((run) => ids.has(String(run.userId)));
  }
  const top = runs.slice(0, PAGE_SIZE);
  const users = await User.find({ _id: { $in: top.map((run) => run.userId) } }).select('name username country').lean();
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const toRow = (run: (typeof runs)[number], index: number) => {
    const user = byId.get(String(run.userId));
    return { rank: index + 1, name: user?.name ?? 'Typist', username: user?.username ?? null, country: user?.country ?? null, wpm: run.wpm, accuracy: run.accuracy, at: run.at, isYou: run.userId.equals(request.userId ?? '000000000000000000000000') };
  };
  const rows = top.map(toRow);
  const myIndex = request.userId ? runs.findIndex((run) => run.userId.equals(request.userId!)) : -1;
  let me = null;
  if (myIndex >= PAGE_SIZE) {
    const mine = await User.findById(request.userId).select('name username country').lean();
    const run = runs[myIndex];
    me = { rank: myIndex + 1, name: mine?.name ?? 'You', username: mine?.username ?? null, country: mine?.country ?? null, wpm: run.wpm, accuracy: run.accuracy, at: run.at, isYou: true };
  }
  return response.json({ seconds, country, period, total: runs.length, rows, me });
});

export default router;
