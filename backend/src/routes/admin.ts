import { Router } from 'express';
import { requireAdmin } from '../lib/admin.js';
import { authenticate } from '../middleware/authenticate.js';
import { Challenge } from '../models/Challenge.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Presence } from '../models/Presence.js';
import { KEPT_LOGS, ONLINE_WINDOW_MS } from '../lib/activity.js';
import { shared } from '../lib/shared.js';
import { allFigures } from '../lib/totalsStore.js';
import { GuestSession } from '../models/GuestSession.js';
import { User } from '../models/User.js';

const router = Router();
router.use(authenticate, requireAdmin);

const DAY = 86400000;
const DAYS = 30;
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const byDay = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } };

/** These add up every guest game and every challenge, so an open dashboard asks for them once a minute at most. */
const lifetime = shared(60_000, () => Promise.all([
  Challenge.aggregate([{ $group: { _id: null, created: { $sum: 1 }, plays: { $sum: '$plays' }, beaten: { $sum: '$beaten' } } }]),
  GuestSession.aggregate([{ $group: { _id: '$clientId', runs: { $sum: 1 }, wpm: { $sum: '$wpm' } } }, { $group: { _id: null, players: { $sum: 1 }, runs: { $sum: '$runs' }, wpm: { $sum: '$wpm' } } }]),
]));

router.get('/overview', async (_request, response) => {
  const now = Date.now();
  const today = new Date(`${dayKey(new Date(now))}T00:00:00.000Z`);
  const ago = (days: number) => new Date(today.getTime() - (days - 1) * DAY);
  const [totalUsers, newToday, newWeek, newMonth, signups, countries, providers, [challengeTotals, guestTotals], recentUsers, players] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ createdAt: { $gte: today } }),
    User.countDocuments({ createdAt: { $gte: ago(7) } }),
    User.countDocuments({ createdAt: { $gte: ago(30) } }),
    User.aggregate([{ $match: { createdAt: { $gte: ago(DAYS) } } }, { $group: { _id: byDay, count: { $sum: 1 } } }]),
    User.aggregate([{ $group: { _id: '$country', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    User.aggregate([{ $group: { _id: { $cond: [{ $ifNull: ['$googleId', false] }, 'Google', 'Email'] }, count: { $sum: 1 } } }]),
    lifetime.get(),
    User.find().sort({ createdAt: -1 }).limit(20).select('name email username country googleId createdAt').lean(),
    allFigures(),
  ]);

  // Run figures come from the running totals, because old runs are not kept.
  const sum = (pick: (data: (typeof players)[number]['data']) => number) => players.reduce((total, player) => total + pick(player.data), 0);
  const totalRuns = sum((data) => data.runs);
  const runsOn = new Map<string, { count: number; users: number }>();
  const kinds = new Map<string, number>();
  const bands = [0, 20, 30, 40, 50, 60, 70, 80, 100];
  const bandCounts = new Map<number, number>();
  for (const { data } of players) {
    for (const day of data.days) {
      if (!day.runs) continue;
      const row = runsOn.get(day.date) ?? { count: 0, users: 0 };
      runsOn.set(day.date, { count: row.count + day.runs, users: row.users + 1 });
    }
    for (const [kind, count] of Object.entries(data.kinds)) kinds.set(kind, (kinds.get(kind) ?? 0) + count);
    const band = [...bands].reverse().find((from) => data.bestWpm >= from) ?? 0;
    bandCounts.set(band, (bandCounts.get(band) ?? 0) + 1);
  }
  const activeSince = (days: number) => {
    const from = dayKey(ago(days));
    return players.filter(({ data }) => data.days.some((day) => day.runs > 0 && day.date >= from)).length;
  };
  const runsToday = runsOn.get(dayKey(today))?.count ?? 0;
  const [activeToday, activeWeek, activeMonth] = [activeSince(1), activeSince(7), activeSince(30)];
  const modes = [...kinds].map(([_id, count]) => ({ _id, count })).sort((left, right) => right.count - left.count);
  const speeds = [...bandCounts].sort(([left], [right]) => left - right).map(([_id, count]) => ({ _id, count }));
  const perUser = players.map(({ userId, data }) => ({ _id: userId, runs: data.runs, best: data.bestWpm, days: data.days.filter((day) => day.runs > 0).length }));
  const totals = [{ races: sum((data) => data.race.races), seconds: sum((data) => data.durationSeconds), wpm: totalRuns ? sum((data) => data.wpmSum) / totalRuns : 0, accuracy: totalRuns ? sum((data) => data.accuracySum) / totalRuns : 0 }];
  const topUsers = [...players].sort((left, right) => right.data.runs - left.data.runs).slice(0, 10)
    .map(({ userId, data }) => ({ _id: userId, runs: data.runs, best: data.bestWpm, seconds: data.durationSeconds, last: data.lastAt }));

  const onlineSince = new Date(now - ONLINE_WINDOW_MS);
  const [onlineTotal, onlineSignedIn, logs] = await Promise.all([
    Presence.countDocuments({ lastSeen: { $gte: onlineSince } }),
    Presence.countDocuments({ lastSeen: { $gte: onlineSince }, userId: { $exists: true } }),
    ActivityLog.find().sort({ createdAt: -1, _id: -1 }).limit(KEPT_LOGS).select('type message who wpm userId createdAt').lean(),
  ]);
  const [guestsToday, guestRecent] = await Promise.all([
    GuestSession.countDocuments({ createdAt: { $gte: today } }),
    GuestSession.find().sort({ createdAt: -1 }).limit(50).lean(),
  ]);
  const present = await Presence.find({ lastSeen: { $gte: onlineSince } }).sort({ firstSeen: 1 }).limit(100).lean();
  const presentNames = new Map((await User.find({ _id: { $in: present.flatMap((row) => row.userId ?? []) } }).select('name').lean()).map((user) => [String(user._id), user.name]));
  const played = new Map((await GuestSession.aggregate([
    { $match: { clientId: { $in: present.map((row) => row._id) } } },
    { $group: { _id: '$clientId', games: { $sum: 1 }, best: { $max: '$wpm' } } },
  ])).map((row) => [row._id, row]));
  const stats = new Map(perUser.map((row) => [String(row._id), row]));
  const topIds = topUsers.map((row) => row._id);
  const topNames = new Map((await User.find({ _id: { $in: topIds } }).select('name email').lean()).map((user) => [String(user._id), user]));

  const signupMap = new Map(signups.map((row) => [row._id, row.count]));
  const daily = Array.from({ length: DAYS }, (_, index) => {
    const date = dayKey(new Date(ago(DAYS).getTime() + index * DAY));
    return { date, signups: signupMap.get(date) ?? 0, runs: runsOn.get(date)?.count ?? 0, activeUsers: runsOn.get(date)?.users ?? 0 };
  });

  return response.json({
    generatedAt: new Date(now),
    online: { total: onlineTotal, signedIn: onlineSignedIn, guests: onlineTotal - onlineSignedIn,
      visitors: present.map((row) => ({
        // Guests show the same four characters here as on their games; the full id stays on the server.
        id: String(row._id).slice(0, 4), name: row.userId ? presentNames.get(String(row.userId)) ?? 'Signed-in user' : null, since: row.firstSeen ?? null,
        country: row.country || null, city: row.city || null, device: row.device || null, browser: row.browser || null, path: row.path || null,
        games: played.get(row._id)?.games ?? 0, bestWpm: played.get(row._id)?.best ?? 0,
      })),
    },
    logs: logs.map((log) => ({ id: String(log._id), type: log.type, message: log.message, at: log.createdAt, person: log.userId ? String(log.userId) : null, who: log.who ?? null, wpm: log.wpm ?? null })),
    guests: {
      runs: guestTotals[0]?.runs ?? 0,
      today: guestsToday,
      players: guestTotals[0]?.players ?? 0,
      averageWpm: guestTotals[0] ? Math.round(guestTotals[0].wpm / guestTotals[0].runs) : 0,
      recent: guestRecent.map((run) => ({
        id: String(run._id), guest: run.clientId.slice(0, 4), mode: run.lessonId.startsWith('lesson-') ? 'lesson' : run.mode,
        timeLimitSeconds: run.timeLimitSeconds, wordCount: run.wordCount, wpm: run.wpm, accuracy: run.accuracy, at: run.createdAt,
        country: run.country || null, city: run.city || null, device: run.device || null,
      })),
    },
    users: { total: totalUsers, newToday, newWeek, newMonth, activeToday, activeWeek, activeMonth },
    runs: { total: totalRuns, today: runsToday, races: totals[0]?.races ?? 0, seconds: totals[0]?.seconds ?? 0, averageWpm: Math.round(totals[0]?.wpm ?? 0), averageAccuracy: Math.round(totals[0]?.accuracy ?? 0) },
    funnel: {
      signedUp: totalUsers,
      playedOnce: perUser.length,
      playedFive: perUser.filter((row) => row.runs >= 5).length,
      cameBack: perUser.filter((row) => row.days >= 2).length,
    },
    challenges: { created: challengeTotals[0]?.created ?? 0, plays: challengeTotals[0]?.plays ?? 0, beaten: challengeTotals[0]?.beaten ?? 0 },
    daily,
    modes: modes.map((row) => ({ label: row._id, count: row.count })),
    countries: countries.map((row) => ({ code: row._id ?? null, count: row.count })),
    providers: providers.map((row) => ({ label: row._id, count: row.count })),
    speeds: speeds.map((row) => ({ from: row._id, count: row.count })),
    recentUsers: recentUsers.map((user) => ({
      id: String(user._id), name: user.name, email: user.email, username: user.username ?? null, country: user.country ?? null,
      google: Boolean(user.googleId), joinedAt: user.createdAt, runs: stats.get(String(user._id))?.runs ?? 0, bestWpm: stats.get(String(user._id))?.best ?? 0,
    })),
    topUsers: topUsers.map((row) => ({
      id: String(row._id), name: topNames.get(String(row._id))?.name ?? 'Deleted account', email: topNames.get(String(row._id))?.email ?? '',
      runs: row.runs, bestWpm: row.best, seconds: row.seconds, lastActive: row.last,
    })),
  });
});

export default router;
