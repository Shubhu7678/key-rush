import mongoose from 'mongoose';
import { AWAY_AFTER_MS, ONLINE_WINDOW_MS } from '../lib/activity.js';
import { busyWith } from '../lib/busy.js';
import type { TypingDay } from '../lib/totals.js';
import { localDay } from '../lib/typingTime.js';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { Presence } from '../models/Presence.js';
import { Totals } from '../models/Totals.js';
import { User } from '../models/User.js';
import { describeVisitor, isAutomated } from '../lib/visitor.js';
import { Router } from '../lib/router.js';
import { saveUsage } from '../lib/usage.js';

const router = Router();
/** The most names one request returns. */
const LISTED = 50;
const CLIENT_ID = /^[a-z0-9-]{16,64}$/;

/** Heartbeat from an open tab. Returns how many people are online right now. */
router.post('/', optionalAuth, async (request: AuthRequest, response) => {
  const clientId = typeof request.body?.clientId === 'string' ? request.body.clientId : '';
  if (!CLIENT_ID.test(clientId)) return response.status(400).json({ message: 'Invalid client id.' });
  const now = new Date();
  const path = typeof request.body?.path === 'string' && request.body.path.startsWith('/') ? request.body.path.slice(0, 80) : '';
  const about = { activeAt: now, path, busy: busyWith([request.body?.busy]) ?? '', ...describeVisitor(request, request.body?.country) };
  // A tab behind another one only says it is still open, so it cannot overwrite what a tab on screen is doing.
  const hidden = request.body?.hidden === true;
  const { activeAt: _activeAt, ...unseen } = about;
  const day = localDay(now, typeof request.body?.timeZone === 'string' ? request.body.timeZone.slice(0, 64) : undefined);
  const set = hidden ? { lastSeen: now, day } : { lastSeen: now, day, ...about };
  const first = hidden ? { firstSeen: now, ...unseen, busy: '' } : { firstSeen: now };
  if (!isAutomated(request)) {
    await Presence.updateOne(
      { _id: clientId },
      request.userId
        ? { $set: { ...set, userId: new mongoose.Types.ObjectId(request.userId) }, $setOnInsert: first }
        : { $set: set, $unset: { userId: 1 }, $setOnInsert: first },
      { upsert: true },
    );
  }
  // Someone signed in on a phone and a laptop is one person.
  const [row] = await Presence.aggregate<{ online: number }>([
    { $match: { lastSeen: { $gte: new Date(now.getTime() - ONLINE_WINDOW_MS) } } },
    { $group: { _id: { $ifNull: ['$userId', '$_id'] } } },
    { $count: 'online' },
  ]);
  return response.json({ online: row?.online ?? 0 });
});

/**
 * Who is online, for the list behind the count. What the leaderboard already shows, and how long they have typed today: never where they are or what page they are on,
 * apart from whether they are typing or away right now, so it is clear who is free to race.
 */
router.get('/', optionalAuth, async (request: AuthRequest, response) => {
  const recent = { lastSeen: { $gte: new Date(Date.now() - ONLINE_WINDOW_MS) } };
  const [rows, guests] = await Promise.all([
    Presence.aggregate<{ _id: mongoose.Types.ObjectId; busy: unknown[]; active?: Date | null; day?: string | null }>([
      { $match: { ...recent, userId: { $exists: true } } },
      { $group: { _id: '$userId', since: { $min: '$firstSeen' }, busy: { $addToSet: '$busy' }, active: { $max: '$activeAt' }, day: { $max: '$day' } } },
      { $sort: { since: -1, _id: 1 } },
    ]),
    Presence.countDocuments({ ...recent, userId: { $exists: false } }),
  ]);
  // Players who asked not to be listed are only counted. They still see themselves.
  const hiding = await User.find({ _id: { $in: rows.map((row) => row._id) }, hideOnline: true }).select('_id').lean();
  const hidden = new Set(hiding.map((user) => String(user._id)).filter((id) => id !== request.userId));
  const ids = rows.map((row) => String(row._id)).filter((id) => !hidden.has(id));
  const you = request.userId && ids.includes(request.userId) ? [request.userId] : [];
  const listed = [...ids.filter((id) => id !== request.userId).slice(0, LISTED - you.length), ...you];
  const [found, totals] = await Promise.all([
    User.find({ _id: { $in: listed } }).select('name username country').lean(),
    Totals.find({ userId: { $in: listed } }).select('userId data.bestWpm data.typing').lean(),
  ]);
  const users = new Map(found.map((user) => [String(user._id), user]));
  const best = new Map(totals.map((row) => [String(row.userId), Math.round((row.data as { bestWpm?: number }).bestWpm ?? 0)]));
  const days = new Map(rows.map((row) => [String(row._id), row.day ?? localDay(new Date())]));
  // Null when it is not known: totals from before typing time was kept have none until the next run.
  const today = new Map(totals.map((row) => {
    const id = String(row.userId);
    const { typing } = row.data as { typing?: TypingDay[] };
    const entry = typing?.find((item) => item.date === days.get(id));
    return [id, !typing || entry?.partial ? null : entry?.seconds ?? 0];
  }));
  const busy = new Map(rows.map((row) => [String(row._id), busyWith(row.busy)]));
  const away = new Set(rows.filter((row) => !row.active || row.active.getTime() < Date.now() - AWAY_AFTER_MS).map((row) => String(row._id)));
  const people = listed.flatMap((id) => {
    const user = users.get(id);
    return user ? [{ id, name: user.name, username: user.username ?? null, country: user.country ?? null, bestWpm: best.get(id) || null, todaySeconds: today.has(id) ? today.get(id)! : 0, busy: away.has(id) ? null : busy.get(id) ?? null, away: away.has(id), isYou: id === request.userId }] : [];
  });
  return response.json({ signedIn: ids.length, guests, hidden: hidden.size, people });
});

/** Called when a tab closes so it stops counting straight away. */
router.post('/leave', async (request, response) => {
  const clientId = typeof request.body?.clientId === 'string' ? request.body.clientId : '';
  // Often the last call for a while, so the counts so far are written down now.
  await Promise.all([CLIENT_ID.test(clientId) ? Presence.deleteOne({ _id: clientId }) : null, saveUsage()]);
  return response.status(204).end();
});

export default router;
