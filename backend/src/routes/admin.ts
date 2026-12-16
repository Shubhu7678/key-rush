import { Router } from 'express';
import { requireAdmin } from '../lib/admin.js';
import { authenticate } from '../middleware/authenticate.js';
import { Challenge } from '../models/Challenge.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { Presence } from '../models/Presence.js';
import { KEPT_LOGS, ONLINE_WINDOW_MS } from '../lib/activity.js';
import { PracticeSession } from '../models/PracticeSession.js';
import { GuestSession } from '../models/GuestSession.js';
import { User } from '../models/User.js';

const router = Router();
router.use(authenticate, requireAdmin);

const DAY = 86400000;
const DAYS = 30;
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const byDay = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } };

router.get('/overview', async (_request, response) => {
  const now = Date.now();
  const today = new Date(`${dayKey(new Date(now))}T00:00:00.000Z`);
  const ago = (days: number) => new Date(today.getTime() - (days - 1) * DAY);
  const activeSince = async (days: number) => (await PracticeSession.distinct('userId', { createdAt: { $gte: ago(days) } })).length;

  const [totalUsers, newToday, newWeek, newMonth, totalRuns, runsToday, activeToday, activeWeek, activeMonth,
    signups, runs, modes, countries, providers, perUser, speeds, totals, challengeTotals, recentUsers, topUsers] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ createdAt: { $gte: today } }),
    User.countDocuments({ createdAt: { $gte: ago(7) } }),
    User.countDocuments({ createdAt: { $gte: ago(30) } }),
    PracticeSession.countDocuments(),
    PracticeSession.countDocuments({ createdAt: { $gte: today } }),
    activeSince(1),
    activeSince(7),
    activeSince(30),
    User.aggregate([{ $match: { createdAt: { $gte: ago(DAYS) } } }, { $group: { _id: byDay, count: { $sum: 1 } } }]),
    PracticeSession.aggregate([
      { $match: { createdAt: { $gte: ago(DAYS) } } },
      { $group: { _id: byDay, count: { $sum: 1 }, users: { $addToSet: '$userId' } } },
      { $project: { count: 1, users: { $size: '$users' } } },
    ]),
    PracticeSession.aggregate([{ $group: { _id: { $cond: [{ $regexMatch: { input: { $ifNull: ['$lessonId', ''] }, regex: /^lesson-/ } }, 'lesson', { $ifNull: ['$mode', 'lesson'] }] }, count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    User.aggregate([{ $group: { _id: '$country', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    User.aggregate([{ $group: { _id: { $cond: [{ $ifNull: ['$googleId', false] }, 'Google', 'Email'] }, count: { $sum: 1 } } }]),
    // Per player: runs and distinct practice days, for activation and retention.
    PracticeSession.aggregate([
      { $group: { _id: '$userId', runs: { $sum: 1 }, days: { $addToSet: byDay }, best: { $max: '$wpm' } } },
      { $project: { runs: 1, best: 1, days: { $size: '$days' } } },
    ]),
    PracticeSession.aggregate([{ $group: { _id: '$userId', best: { $max: '$wpm' } } }, { $bucket: { groupBy: '$best', boundaries: [0, 20, 30, 40, 50, 60, 70, 80, 100, 1000], default: 1000, output: { count: { $sum: 1 } } } }]),
    PracticeSession.aggregate([{ $group: { _id: null, seconds: { $sum: '$durationSeconds' }, wpm: { $avg: '$wpm' }, accuracy: { $avg: '$accuracy' }, races: { $sum: { $cond: [{ $eq: ['$mode', 'race'] }, 1, 0] } } } }]),
    Challenge.aggregate([{ $group: { _id: null, created: { $sum: 1 }, plays: { $sum: '$plays' }, beaten: { $sum: '$beaten' } } }]),
    User.find().sort({ createdAt: -1 }).limit(20).select('name email username country googleId createdAt').lean(),
    PracticeSession.aggregate([{ $group: { _id: '$userId', runs: { $sum: 1 }, best: { $max: '$wpm' }, seconds: { $sum: '$durationSeconds' }, last: { $max: '$createdAt' } } }, { $sort: { runs: -1 } }, { $limit: 10 }]),
  ]);

  const onlineSince = new Date(now - ONLINE_WINDOW_MS);
  const [onlineTotal, onlineSignedIn, logs] = await Promise.all([
    Presence.countDocuments({ lastSeen: { $gte: onlineSince } }),
    Presence.countDocuments({ lastSeen: { $gte: onlineSince }, userId: { $exists: true } }),
    ActivityLog.find().sort({ createdAt: -1, _id: -1 }).limit(KEPT_LOGS).select('type message createdAt').lean(),
  ]);
  const [guestTotals, guestsToday, guestRecent] = await Promise.all([
    GuestSession.aggregate([{ $group: { _id: '$clientId', runs: { $sum: 1 }, wpm: { $sum: '$wpm' } } }, { $group: { _id: null, players: { $sum: 1 }, runs: { $sum: '$runs' }, wpm: { $sum: '$wpm' } } }]),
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
  const runMap = new Map(runs.map((row) => [row._id, row]));
  const daily = Array.from({ length: DAYS }, (_, index) => {
    const date = dayKey(new Date(ago(DAYS).getTime() + index * DAY));
    return { date, signups: signupMap.get(date) ?? 0, runs: runMap.get(date)?.count ?? 0, activeUsers: runMap.get(date)?.users ?? 0 };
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
    logs: logs.map((log) => ({ id: String(log._id), type: log.type, message: log.message, at: log.createdAt })),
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
