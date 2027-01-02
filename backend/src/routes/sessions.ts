import mongoose from 'mongoose';
import { z } from 'zod';
import { authenticate, type AuthRequest } from '../middleware/authenticate.js';
import { PracticeSession } from '../models/PracticeSession.js';
import { dayKey } from '../lib/daily.js';
import { joinLeague, weekKey } from '../lib/league.js';
import { rankingsFor } from '../lib/leaderboard.js';
import { logActivity } from '../lib/activity.js';
import { onceOnly } from '../lib/onceOnly.js';
import { average, hindiRecords, modeRecords, type Run } from '../lib/totals.js';
import { countRun, KEPT_RUNS, totalsFor, trimRuns, typingDays } from '../lib/totalsStore.js';
import { bestByDay, bestDayBefore, DEFAULT_GOAL_MINUTES, localDay, shiftDay, streaks, typingWeek } from '../lib/typingTime.js';
import { User } from '../models/User.js';
import { reportError } from '../lib/errors.js';
import { Router } from '../lib/router.js';

const router = Router();
/** Faster than this is a script, not a typist. */
const MAX_WPM = 300;
const sessionSchema = z.object({
  lessonId: z.string().min(1).max(60),
  language: z.enum(['english', 'hindi']).optional(),
  sentence: z.string().max(5000).optional().default(''),
  mode: z.enum(['lesson', 'time', 'words', 'quote', 'race', 'daily', 'exam', 'own']).default('lesson'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  timeLimitSeconds: z.union([z.literal(0), z.literal(10), z.literal(15), z.literal(30), z.literal(60), z.literal(120), z.literal(600), z.literal(900)]).default(30),
  wordCount: z.number().int().min(0).max(500).default(0),
  quoteLength: z.enum(['short', 'medium', 'long']).default('short'),
  includePunctuation: z.boolean().default(false),
  includeNumbers: z.boolean().default(false),
  wpm: z.number().min(0).max(MAX_WPM),
  accuracy: z.number().min(0).max(100),
  mistakes: z.number().int().min(0),
  durationSeconds: z.number().int().min(0).max(3600),
  // Extras: a strange value is left out, never a reason to lose the run.
  rawWpm: z.number().min(0).max(500).optional().catch(undefined),
  consistency: z.number().min(0).max(100).optional().catch(undefined),
  dailyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  racePlace: z.number().int().min(1).max(20).optional(),
  raceSize: z.number().int().min(1).max(20).optional(),
  passed: z.boolean().optional(),
  keyStats: z.array(z.object({
    key: z.string().length(1),
    attempts: z.number().int().min(1).max(5000),
    mistakes: z.number().int().min(0).max(5000),
  }).refine((stat) => stat.mistakes <= stat.attempts, { message: 'Key mistakes cannot exceed attempts.' })).max(80).optional().default([]),
})
  // A timed test ends when its clock does; a shorter one did not happen.
  .refine((run) => run.mode !== 'time' || run.lessonId.startsWith('lesson-') || run.durationSeconds >= run.timeLimitSeconds - 1, { message: 'The test ended too early.' });

router.use(authenticate);

/** A login outlives its account by a few days, and nothing may be saved for someone who is gone. */
router.post('*', async (request: AuthRequest, response, next) => {
  try {
    return await User.exists({ _id: request.userId }) ? next() : response.status(401).json({ message: 'This account no longer exists.' });
  } catch (error) {
    return next(error);
  }
});

type SessionInput = z.infer<typeof sessionSchema>;
const DAILY_BONUS = 20;
const zoneOf = (value: unknown) => (typeof value === 'string' && value.length <= 60 ? value : undefined);
const IMPORT_WINDOW_MS = 30 * 86400000;

/** Saves one run. `playedAt` is only given for runs handed in later: a guest's, or one that could not be saved at the time. */
async function saveRun(userId: string, input: SessionInput, playedAt?: Date, timeZone?: string) {
  const { wpm, accuracy, durationSeconds, mode, racePlace } = input;
  const data = { ...input };
  // A daily run only counts for the day it was actually played (with leeway around midnight).
  const when = playedAt ?? new Date();
  const validDays = [dayKey(when), dayKey(new Date(when.getTime() - 3600000))];
  if (mode !== 'daily' || !data.dailyDate || !validDays.includes(data.dailyDate)) delete data.dailyDate;
  // Loaded before the run is saved, so a first-time build of the totals cannot include it twice.
  const totals = await totalsFor(userId);
  const firstDaily = data.dailyDate && !totals.days.some((day) => day.date === data.dailyDate && day.daily);
  const raceBonus = mode === 'race' ? racePlace === 1 ? 15 : racePlace === 2 ? 5 : 0 : 0;
  // Anyone can paste an easy text, so their own text earns nothing.
  const xpEarned = mode === 'own' ? 0 : 10 + raceBonus + (firstDaily ? DAILY_BONUS : 0)
    + Math.min(30, Math.floor(wpm / 4))
    + Math.floor(accuracy / 10)
    + Math.min(10, Math.floor(durationSeconds / 30));
  const session = await PracticeSession.create({ ...data, localDate: localDay(when, timeZone), xpEarned, userId, ...(playedAt ? { createdAt: playedAt } : {}) });
  // The run itself is safe now. If counting fails it is picked up with the next run, and nothing is trimmed before that.
  await countRun(userId, session.toObject() as unknown as Run)
    .then(() => trimRuns(userId))
    .catch((error) => reportError('Counting or trimming runs failed', error));
  // The first run of a week puts you in a league. A league problem must never lose the run itself.
  if (!playedAt || weekKey(playedAt) === weekKey()) await joinLeague(userId).catch((error) => reportError('League join failed', error));
  return session;
}

router.post('/import', async (request: AuthRequest, response) => {
  const runs = Array.isArray(request.body?.runs) ? request.body.runs.slice(0, 50) : [];
  const now = Date.now();
  let imported = 0;
  // Runs the browser need not send again: saved now or before, or never going to be accepted.
  const settled: string[] = [];
  for (const run of runs) {
    const parsed = sessionSchema.safeParse(run);
    if (!parsed.success) {
      if (typeof run?.runId === 'string') settled.push(run.runId);
      continue;
    }
    const time = Date.parse(run.playedAt);
    const playedAt = new Date(Number.isFinite(time) ? Math.min(now, Math.max(now - IMPORT_WINDOW_MS, time)) : now);
    const saved = await onceOnly(request.userId!, run.runId, () => saveRun(request.userId!, parsed.data, playedAt, zoneOf(request.body.timeZone)))
      .catch((error) => { void reportError('Saving a late run failed', error); return 'failed' as const; });
    if (saved === 'failed') continue;
    if (saved !== 'busy' && typeof run.runId === 'string') settled.push(run.runId);
    if (typeof saved !== 'string') imported += 1;
  }
  if (imported) {
    const owner = await User.findById(request.userId).select('name').lean();
    void logActivity('run', `${owner?.name ?? 'Someone'} saved ${imported} ${request.body.late === true ? 'late' : 'guest'} ${imported === 1 ? 'run' : 'runs'} to their account`, request.userId, { who: owner?.name });
  }
  return response.status(201).json({ imported, settled });
});

router.post('/', async (request: AuthRequest, response) => {
  const parsed = sessionSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Practice result is invalid.' });
  const { wpm, mode, racePlace } = parsed.data;
  const timeZone = zoneOf(request.body.timeZone);
  const session = await onceOnly(request.userId!, request.body.runId, () => saveRun(request.userId!, parsed.data, undefined, timeZone))
    .catch((error) => { void reportError('Saving a run failed', error); return null; });
  if (!session) return response.status(500).json({ message: 'Could not save this run right now.' });
  if (typeof session === 'string') return response.status(409).json({ message: 'This run is already saved.' });
  // Keeps the reminder on the player's own day when they travel.
  if (timeZone) await User.updateOne({ _id: request.userId, streakReminder: true, timeZone: { $ne: timeZone } }, { $set: { timeZone } }).catch(() => undefined);
  const runner = await User.findById(request.userId).select('name').lean();
  const { timeLimitSeconds, wordCount } = parsed.data;
  const what = parsed.data.lessonId.startsWith('lesson-') ? 'finished a lesson'
    : mode === 'race' ? (racePlace ? `finished a race in place ${racePlace}` : 'finished a race')
    : mode === 'time' ? `finished a ${timeLimitSeconds}s test` : mode === 'words' ? `finished a ${wordCount}-word test`
      : mode === 'quote' ? 'finished a quote test' : mode === 'daily' ? 'finished the daily challenge' : mode === 'exam' ? `${parsed.data.passed ? 'passed' : 'finished'} an exam practice` : mode === 'own' ? 'typed their own text' : 'finished a lesson';
  void logActivity('run', `${runner?.name ?? 'Someone'} ${what} at ${Math.round(wpm)} WPM`, request.userId, { who: runner?.name, wpm });
  return response.status(201).json({ session });
});

router.get('/', async (request: AuthRequest, response) => {
  const sessions = await PracticeSession.find({ userId: request.userId })
    .sort({ createdAt: -1 })
    .limit(KEPT_RUNS)
    .select('lessonId language sentence mode difficulty timeLimitSeconds wordCount quoteLength includePunctuation includeNumbers wpm accuracy mistakes durationSeconds keyStats racePlace raceSize xpEarned createdAt');
  return response.json({ sessions });
});

router.get('/stats', async (request: AuthRequest, response) => {
  const [totals, owner] = await Promise.all([totalsFor(request.userId!), User.findById(request.userId).select('dailyMinutes').lean()]);
  const days = await typingDays(request.userId!, totals);
  const today = localDay(new Date(), zoneOf(request.query.timeZone));
  const bests = bestByDay(totals, days, zoneOf(request.query.timeZone));
  const week = typingWeek(days, today);
  const streak = streaks(days, today);
  const { race } = totals;
  const raceStats = {
    races: race.races,
    rankedRaces: race.ranked,
    wins: race.wins,
    podiums: race.podiums,
    averagePlace: average(race.placeSum, race.ranked, 1),
    bestWpm: race.bestWpm,
    averageWpm: average(race.wpmSum, race.races, 1),
    currentWinStreak: race.winStreak,
    bestWinStreak: race.bestWinStreak,
    recent: race.recent,
  };
  const lessonProgress = Object.entries(totals.lessons).sort(([left], [right]) => left.localeCompare(right)).map(([lessonId, bestWpm]) => ({ lessonId, bestWpm }));
  return response.json({
    stats: {
      gamesPlayed: totals.runs,
      totalDurationSeconds: totals.durationSeconds,
      averageWpm: average(totals.wpmSum, totals.runs, 2),
      bestWpm: totals.bestWpm,
      averageAccuracy: average(totals.accuracySum, totals.runs, 1),
      totalMistakes: totals.mistakes,
      totalXp: totals.xp,
      todayRuns: week[week.length - 1].runs,
      dailyDoneToday: totals.days.some((day) => day.date === dayKey(new Date()) && day.daily),
      dailyMinutes: owner?.dailyMinutes ?? DEFAULT_GOAL_MINUTES,
      typingWeek: week,
      bestDay: bestDayBefore(days, today),
      currentStreak: streak.current,
      longestStreak: streak.longest,
      lessonsCompleted: lessonProgress.length,
      raceStats,
      lessonProgress,
      modeRecords: modeRecords(totals),
      hindiRecords: hindiRecords(totals),
      activityDays: days
        .filter((day) => day.runs > 0 && day.date >= shiftDay(today, -364))
        .map((day) => ({ date: day.date, runs: day.runs, seconds: day.partial ? null : day.seconds, best: bests.get(day.date) ?? null }))
        .reverse(),
      keyStats: [...totals.keys].sort((left, right) => right.mistakes - left.mistakes || left.key.localeCompare(right.key)),
    },
  });
});

router.get('/rankings', async (request: AuthRequest, response) => {
  return response.json(await rankingsFor(new mongoose.Types.ObjectId(request.userId)));
});

export default router;
