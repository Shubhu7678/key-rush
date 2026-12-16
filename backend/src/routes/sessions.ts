import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate, type AuthRequest } from '../middleware/authenticate.js';
import { PracticeSession } from '../models/PracticeSession.js';
import { dayKey } from '../lib/daily.js';
import { joinLeague, weekKey } from '../lib/league.js';
import { rankingsFor } from '../lib/leaderboard.js';
import { logActivity } from '../lib/activity.js';
import { User } from '../models/User.js';

const router = Router();
const sessionSchema = z.object({
  lessonId: z.string().min(1).max(60),
  sentence: z.string().max(5000).optional().default(''),
  mode: z.enum(['lesson', 'time', 'words', 'quote', 'race', 'daily']).default('lesson'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  timeLimitSeconds: z.union([z.literal(0), z.literal(10), z.literal(15), z.literal(30), z.literal(60), z.literal(120)]).default(30),
  wordCount: z.number().int().min(0).max(500).default(0),
  quoteLength: z.enum(['short', 'medium', 'long']).default('short'),
  includePunctuation: z.boolean().default(false),
  includeNumbers: z.boolean().default(false),
  wpm: z.number().min(0).max(500),
  accuracy: z.number().min(0).max(100),
  mistakes: z.number().int().min(0),
  durationSeconds: z.number().int().min(0).max(3600),
  dailyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  racePlace: z.number().int().min(1).max(10).optional(),
  raceSize: z.number().int().min(1).max(10).optional(),
  keyStats: z.array(z.object({
    key: z.string().length(1),
    attempts: z.number().int().min(1).max(5000),
    mistakes: z.number().int().min(0).max(5000),
  }).refine((stat) => stat.mistakes <= stat.attempts, { message: 'Key mistakes cannot exceed attempts.' })).max(80).optional().default([]),
});

router.use(authenticate);

type SessionInput = z.infer<typeof sessionSchema>;
const DAILY_BONUS = 20;
const IMPORT_WINDOW_MS = 30 * 86400000;

/** Saves one run. `playedAt` is only given for runs imported from a guest. */
async function saveRun(userId: string, input: SessionInput, playedAt?: Date) {
  const { wpm, accuracy, durationSeconds, mode, racePlace } = input;
  const data = { ...input };
  // A daily run only counts for the day it was actually played (with leeway around midnight).
  const when = playedAt ?? new Date();
  const validDays = [dayKey(when), dayKey(new Date(when.getTime() - 3600000))];
  if (mode !== 'daily' || !data.dailyDate || !validDays.includes(data.dailyDate)) delete data.dailyDate;
  const firstDaily = data.dailyDate && !(await PracticeSession.exists({ userId, dailyDate: data.dailyDate }));
  const raceBonus = mode === 'race' ? racePlace === 1 ? 15 : racePlace === 2 ? 5 : 0 : 0;
  const xpEarned = 10 + raceBonus + (firstDaily ? DAILY_BONUS : 0)
    + Math.min(30, Math.floor(wpm / 4))
    + Math.floor(accuracy / 10)
    + Math.min(10, Math.floor(durationSeconds / 30));
  const session = await PracticeSession.create({ ...data, xpEarned, userId, ...(playedAt ? { createdAt: playedAt } : {}) });
  // The first run of a week puts you in a league. A league problem must never lose the run itself.
  if (!playedAt || weekKey(playedAt) === weekKey()) await joinLeague(userId).catch((error) => console.error('League join failed:', error));
  return session;
}

router.post('/import', async (request: AuthRequest, response) => {
  const runs = Array.isArray(request.body?.runs) ? request.body.runs.slice(0, 50) : [];
  const now = Date.now();
  let imported = 0;
  for (const run of runs) {
    const parsed = sessionSchema.safeParse(run);
    if (!parsed.success) continue;
    const time = Date.parse(run.playedAt);
    const playedAt = new Date(Number.isFinite(time) ? Math.min(now, Math.max(now - IMPORT_WINDOW_MS, time)) : now);
    await saveRun(request.userId!, parsed.data, playedAt);
    imported += 1;
  }
  if (imported) {
    const owner = await User.findById(request.userId).select('name').lean();
    void logActivity('run', `${owner?.name ?? 'Someone'} saved ${imported} guest ${imported === 1 ? 'run' : 'runs'} to their account`, request.userId);
  }
  return response.status(201).json({ imported });
});

router.post('/', async (request: AuthRequest, response) => {
  const parsed = sessionSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Practice result is invalid.' });
  const { wpm, mode, racePlace } = parsed.data;
  const session = await saveRun(request.userId!, parsed.data);
  const runner = await User.findById(request.userId).select('name').lean();
  const { timeLimitSeconds, wordCount } = parsed.data;
  const what = parsed.data.lessonId.startsWith('lesson-') ? 'finished a lesson'
    : mode === 'race' ? (racePlace ? `finished a race in place ${racePlace}` : 'finished a race')
    : mode === 'time' ? `finished a ${timeLimitSeconds}s test` : mode === 'words' ? `finished a ${wordCount}-word test`
      : mode === 'quote' ? 'finished a quote test' : mode === 'daily' ? 'finished the daily challenge' : 'finished a lesson';
  void logActivity('run', `${runner?.name ?? 'Someone'} ${what} at ${Math.round(wpm)} WPM`, request.userId);
  return response.status(201).json({ session });
});

router.get('/', async (request: AuthRequest, response) => {
  const sessions = await PracticeSession.find({ userId: request.userId })
    .sort({ createdAt: -1 })
    .limit(100)
    .select('lessonId sentence mode difficulty timeLimitSeconds wordCount quoteLength includePunctuation includeNumbers wpm accuracy mistakes durationSeconds keyStats racePlace raceSize xpEarned createdAt');
  return response.json({ sessions });
});

router.get('/stats', async (request: AuthRequest, response) => {
  const userId = new mongoose.Types.ObjectId(request.userId);
  const [summary] = await PracticeSession.aggregate([
    { $match: { userId } },
    {
      $group: {
        _id: null,
        gamesPlayed: { $sum: 1 },
        totalDurationSeconds: { $sum: '$durationSeconds' },
        averageWpm: { $avg: '$wpm' },
        bestWpm: { $max: '$wpm' },
        averageAccuracy: { $avg: '$accuracy' },
        totalMistakes: { $sum: '$mistakes' },
        totalXp: { $sum: { $ifNull: ['$xpEarned', 0] } },
      },
    },
  ]);
  const modeRecords = await PracticeSession.aggregate([
    { $match: { userId, lessonId: { $not: /^lesson-/ }, $or: [{ mode: { $in: ['time', 'words'] } }, { mode: { $exists: false } }] } },
    { $sort: { wpm: -1, accuracy: -1 } },
    {
      $group: {
        _id: {
          mode: { $ifNull: ['$mode', 'time'] },
          target: {
            $cond: [
              { $eq: [{ $ifNull: ['$mode', 'time'] }, 'time'] },
              { $ifNull: ['$timeLimitSeconds', 30] },
              { $ifNull: ['$wordCount', 0] },
            ],
          },
        },
        runs: { $sum: 1 },
        averageWpm: { $avg: '$wpm' },
        bestWpm: { $max: '$wpm' },
        bestAccuracy: { $first: '$accuracy' },
        bestAt: { $first: '$createdAt' },
        averageAccuracy: { $avg: '$accuracy' },
      },
    },
    { $sort: { '_id.mode': 1, '_id.target': 1 } },
  ]);
  const lessonProgress = await PracticeSession.aggregate([
    // A lesson counts once it has been passed: accurate, and actually typed rather than left running.
    { $match: { userId, lessonId: /^lesson-/, accuracy: { $gte: 90 }, wpm: { $gte: 5 } } },
    { $group: { _id: '$lessonId', bestWpm: { $max: '$wpm' } } },
    { $sort: { _id: 1 } },
  ]);
  const keyStats = await PracticeSession.aggregate([
    { $match: { userId, 'keyStats.0': { $exists: true } } },
    { $unwind: '$keyStats' },
    {
      $group: {
        _id: '$keyStats.key',
        attempts: { $sum: '$keyStats.attempts' },
        mistakes: { $sum: '$keyStats.mistakes' },
      },
    },
    { $sort: { mistakes: -1, _id: 1 } },
  ]);
  const activityDays = await PracticeSession.aggregate([
    { $match: { userId } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, runs: { $sum: 1 } } },
    { $sort: { _id: -1 } },
  ]);
  const raceSessions = await PracticeSession.find({ userId, mode: 'race' })
    .sort({ createdAt: -1 })
    .limit(2000)
    .select('racePlace raceSize wpm accuracy mistakes durationSeconds xpEarned createdAt')
    .lean();
  // Races saved before places were recorded count as played, but not towards wins or win rate.
  const rankedPlaces = raceSessions.map((race) => race.racePlace).filter((place): place is number => typeof place === 'number');
  let currentWinStreak = 0;
  while (rankedPlaces[currentWinStreak] === 1) currentWinStreak += 1;
  let bestWinStreak = 0;
  let winRun = 0;
  for (const place of rankedPlaces) {
    winRun = place === 1 ? winRun + 1 : 0;
    bestWinStreak = Math.max(bestWinStreak, winRun);
  }
  const raceStats = {
    races: raceSessions.length,
    rankedRaces: rankedPlaces.length,
    wins: rankedPlaces.filter((place) => place === 1).length,
    podiums: rankedPlaces.filter((place) => place <= 3).length,
    averagePlace: rankedPlaces.length ? Math.round(rankedPlaces.reduce((total, place) => total + place, 0) / rankedPlaces.length * 10) / 10 : 0,
    bestWpm: raceSessions.reduce((best, race) => Math.max(best, race.wpm), 0),
    averageWpm: raceSessions.length ? Math.round(raceSessions.reduce((total, race) => total + race.wpm, 0) / raceSessions.length * 10) / 10 : 0,
    currentWinStreak,
    bestWinStreak,
    recent: raceSessions.slice(0, 10).map((race) => ({
      id: String(race._id),
      place: race.racePlace ?? null,
      size: race.raceSize ?? null,
      wpm: race.wpm,
      accuracy: race.accuracy,
      mistakes: race.mistakes,
      durationSeconds: race.durationSeconds,
      xpEarned: race.xpEarned ?? 0,
      createdAt: race.createdAt,
    })),
  };
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const daySet = new Set<string>(activityDays.map((day: { _id: string }) => day._id));
  const todayRuns = activityDays.find((day: { _id: string }) => day._id === today)?.runs ?? 0;
  let currentStreak = 0;
  let streakDate = daySet.has(today) ? today : yesterday;
  while (daySet.has(streakDate)) {
    currentStreak += 1;
    const prior = new Date(`${streakDate}T00:00:00.000Z`);
    prior.setUTCDate(prior.getUTCDate() - 1);
    streakDate = prior.toISOString().slice(0, 10);
  }
  let longestStreak = 0;
  let runningStreak = 0;
  let previousDay: string | null = null;
  for (const { _id } of [...activityDays].reverse() as Array<{ _id: string }>) {
    const current = new Date(`${_id}T00:00:00.000Z`);
    if (previousDay) {
      const prior = new Date(`${previousDay}T00:00:00.000Z`);
      prior.setUTCDate(prior.getUTCDate() + 1);
      runningStreak = current.getTime() === prior.getTime() ? runningStreak + 1 : 1;
    } else {
      runningStreak = 1;
    }
    longestStreak = Math.max(longestStreak, runningStreak);
    previousDay = _id;
  }
  return response.json({
    stats: {
      gamesPlayed: summary?.gamesPlayed ?? 0,
      totalDurationSeconds: summary?.totalDurationSeconds ?? 0,
      averageWpm: Math.round((summary?.averageWpm ?? 0) * 100) / 100,
      bestWpm: summary?.bestWpm ?? 0,
      averageAccuracy: Math.round((summary?.averageAccuracy ?? 0) * 10) / 10,
      totalMistakes: summary?.totalMistakes ?? 0,
      totalXp: summary?.totalXp ?? 0,
      todayRuns,
      dailyGoal: 3,
      currentStreak,
      longestStreak,
      lessonsCompleted: lessonProgress.length,
      raceStats,
      lessonProgress: lessonProgress.map((lesson: { _id: string; bestWpm: number }) => ({
        lessonId: lesson._id,
        bestWpm: lesson.bestWpm,
      })),
      modeRecords: modeRecords.map((record: { _id: { mode: 'time' | 'words'; target: number }; runs: number; averageWpm: number; bestWpm: number; bestAccuracy: number; bestAt: Date; averageAccuracy: number }) => ({
        mode: record._id.mode,
        target: record._id.target,
        runs: record.runs,
        averageWpm: Math.round(record.averageWpm * 100) / 100,
        bestWpm: record.bestWpm,
        bestAccuracy: record.bestAccuracy,
        bestAt: record.bestAt,
        averageAccuracy: Math.round(record.averageAccuracy * 10) / 10,
      })),
      activityDays: activityDays
        .filter((day: { _id: string }) => day._id >= new Date(Date.now() - 364 * 86400000).toISOString().slice(0, 10))
        .map((day: { _id: string; runs: number }) => ({ date: day._id, runs: day.runs })),
      keyStats: keyStats.map((stat: { _id: string; attempts: number; mistakes: number }) => ({
        key: stat._id,
        attempts: stat.attempts,
        mistakes: stat.mistakes,
      })),
    },
  });
});

router.get('/rankings', async (request: AuthRequest, response) => {
  return response.json(await rankingsFor(new mongoose.Types.ObjectId(request.userId)));
});

export default router;
