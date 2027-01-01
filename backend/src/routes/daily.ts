import { dailyPassage, dayKey } from '../lib/daily.js';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { User } from '../models/User.js';
import { rankRows, totalsFor } from '../lib/totalsStore.js';
import { Router } from '../lib/router.js';

const router = Router();
const SHOWN = 20;

router.get('/', optionalAuth, async (request: AuthRequest, response) => {
  const now = new Date();
  const date = dayKey(now);
  // Each player's best attempt today.
  const [everyone, mine] = await Promise.all([rankRows(request.userId), request.userId ? totalsFor(request.userId) : null]);
  const bests = everyone
    .flatMap(({ userId, days }) => {
      const best = days.find((day) => day.date === date)?.daily;
      return best ? [{ _id: userId, ...best }] : [];
    })
    .sort((left, right) => right.wpm - left.wpm || right.accuracy - left.accuracy || left.at.getTime() - right.at.getTime());
  const top = bests.slice(0, SHOWN);
  const users = await User.find({ _id: { $in: top.map((row) => row._id) } }).select('name username country').lean();
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const myIndex = request.userId ? bests.findIndex((row) => String(row._id) === request.userId) : -1;

  const myDays = mine?.days ?? [];
  const played = new Map(myDays.flatMap((day) => (day.daily ? [[day.date, day.daily.wpm] as const] : [])));
  let streak = 0;
  if (request.userId) {
    let cursor = new Date(`${date}T00:00:00.000Z`);
    if (!played.has(date)) cursor = new Date(cursor.getTime() - 86400000);
    while (played.has(dayKey(cursor))) {
      streak += 1;
      cursor = new Date(cursor.getTime() - 86400000);
    }
  }

  // Your best speed on each of the last 7 days (null where you didn't play).
  const weekDays = Array.from({ length: 7 }, (_, index) => dayKey(new Date(Date.parse(`${date}T00:00:00.000Z`) - (6 - index) * 86400000)));
  return response.json({
    week: weekDays.map((day) => ({ date: day, wpm: played.get(day) ?? null })),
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
