import mongoose from 'mongoose';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { bestRuns, rankingsFor, RANKED_TESTS } from '../lib/leaderboard.js';
import { User } from '../models/User.js';
import { average, hindiRecords, modeRecords } from '../lib/totals.js';
import { rankRows, totalsFor } from '../lib/totalsStore.js';
import { Router } from '../lib/router.js';

const router = Router();

// Public profile: only what a typist would show off. Never the email address.
router.get('/users/:username', async (request, response) => {
  const user = await User.findOne({ username: String(request.params.username).toLowerCase() }).select('name username country createdAt').lean();
  if (!user) return response.status(404).json({ message: 'No typist with that username.' });
  const userId = user._id as mongoose.Types.ObjectId;
  const totals = await totalsFor(userId);
  const rankings = await rankingsFor(userId);
  return response.json({
    profile: {
      name: user.name,
      username: user.username,
      country: user.country ?? null,
      joinedAt: user.createdAt,
      gamesPlayed: totals.runs,
      totalDurationSeconds: totals.durationSeconds,
      averageWpm: average(totals.wpmSum, totals.runs, 2),
      bestWpm: totals.bestWpm,
      averageAccuracy: average(totals.accuracySum, totals.runs, 1),
      totalXp: totals.xp,
      raceWins: totals.race.wins,
      // Wins mean little without the races they came from, so the page shows both.
      races: totals.race.races,
      modeRecords: modeRecords(totals),
      hindiRecords: hindiRecords(totals),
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

  const players = await rankRows(request.userId);
  const runs = bestRuns(country ? players.filter((player) => player.country === country) : players, seconds, since);
  const from = Math.min(Math.max(0, Math.floor(Number(request.query.from)) || 0), runs.length);
  const top = runs.slice(from, from + PAGE_SIZE);
  const users = await User.find({ _id: { $in: top.map((run) => run.userId) } }).select('name username country').lean();
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const toRow = (run: (typeof runs)[number], index: number) => {
    const user = byId.get(String(run.userId));
    return { rank: from + index + 1, name: user?.name ?? 'Typist', username: user?.username ?? null, country: user?.country ?? null, wpm: run.wpm, accuracy: run.accuracy, at: run.at, isYou: run.userId.equals(request.userId ?? '000000000000000000000000') };
  };
  const rows = top.map(toRow);
  const myIndex = request.userId ? runs.findIndex((run) => run.userId.equals(request.userId!)) : -1;
  let me = null;
  if (myIndex >= from + PAGE_SIZE) {
    const mine = await User.findById(request.userId).select('name username country').lean();
    const run = runs[myIndex];
    me = { rank: myIndex + 1, name: mine?.name ?? 'You', username: mine?.username ?? null, country: mine?.country ?? null, wpm: run.wpm, accuracy: run.accuracy, at: run.at, isYou: true };
  }
  return response.json({ seconds, country, period, total: runs.length, rows, me });
});

export default router;
