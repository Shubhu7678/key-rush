import type { NextFunction, Response } from 'express';
import mongoose from 'mongoose';
import { AWAY_AFTER_MS, ONLINE_WINDOW_MS } from '../lib/activity.js';
import { busyWith } from '../lib/busy.js';
import { RANKED_TESTS, type TotalsData } from '../lib/totals.js';
import { localDay } from '../lib/typingTime.js';
import { authenticate, type AuthRequest } from '../middleware/authenticate.js';
import { Friend, type FriendData } from '../models/Friend.js';
import { Presence } from '../models/Presence.js';
import { Totals } from '../models/Totals.js';
import { User } from '../models/User.js';
import { Router } from '../lib/router.js';

const router = Router();
router.use(authenticate);
const MOST = 100;
const ID = /^[a-f0-9]{24}$/;

const route = (handler: (request: AuthRequest, response: Response) => Promise<unknown>) =>
  (request: AuthRequest, response: Response, next: NextFunction) => { handler(request, response).catch(next); };
const pairOf = (left: string, right: string) => [left, right].sort().join(':');
const them = (request: AuthRequest) => String(request.params.id);
const other = (pair: FriendData, me: string) => String(pair.users.find((id) => String(id) !== me));

router.get('/', route(async (request, response) => {
  const me = request.userId!;
  const pairs = await Friend.find({ users: me, status: { $ne: 'declined' } }).sort({ at: -1 }).limit(4 * MOST).lean<FriendData[]>();
  // The one who was turned down still sees their question as open, and is not told.
  const declined = await Friend.find({ users: me, from: me, status: 'declined', takenBack: { $ne: true } }).lean<FriendData[]>();
  const friends = pairs.filter((pair) => pair.status === 'friends').map((pair) => other(pair, me));
  const asked = pairs.filter((pair) => pair.status === 'asked');
  const board = [me, ...friends];
  const [users, totals, tabs] = await Promise.all([
    User.find({ _id: { $in: [...board, ...asked.map((pair) => other(pair, me)), ...declined.map((pair) => other(pair, me))] } }).select('name username country hideOnline').lean(),
    Totals.find({ userId: { $in: board } }).select('userId data.records').lean(),
    Presence.find({ userId: { $in: friends }, lastSeen: { $gte: new Date(Date.now() - ONLINE_WINDOW_MS) } }).select('userId busy activeAt').lean(),
  ]);
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const records = new Map(totals.map((row) => [String(row.userId), (row.data as TotalsData).records ?? {}]));
  const person = (id: string) => {
    const user = byId.get(id);
    return user ? [{ id, name: user.name, username: user.username ?? null, country: user.country ?? null }] : [];
  };
  return response.json({
    people: board.flatMap((id) => person(id).map((entry) => {
      const mine = tabs.filter((tab) => String(tab.userId) === id);
      const active = mine.some((tab) => tab.activeAt && tab.activeAt.getTime() > Date.now() - AWAY_AFTER_MS);
      return {
        ...entry,
        isYou: id === me,
        // Someone who is not in the online list is not shown as online to friends either.
        online: mine.length > 0 && !byId.get(id)?.hideOnline,
        away: !active,
        busy: active && !byId.get(id)?.hideOnline ? busyWith(mine.map((tab) => tab.busy)) : null,
        best: Object.fromEntries(RANKED_TESTS.map((seconds) => {
          const record = records.get(id)?.[`time:${seconds}`];
          return [seconds, record ? { wpm: record.bestWpm, accuracy: record.bestAccuracy } : null];
        })),
      };
    })),
    incoming: asked.filter((pair) => String(pair.from) !== me).flatMap((pair) => person(other(pair, me))),
    outgoing: [...asked.filter((pair) => String(pair.from) === me), ...declined].flatMap((pair) => person(other(pair, me))),
  });
}));

/** How many people are waiting for an answer, for the number in the menu. */
router.get('/waiting', route(async (request, response) => {
  return response.json({ waiting: await Friend.countDocuments({ users: request.userId, status: 'asked', from: { $ne: new mongoose.Types.ObjectId(request.userId) } }) });
}));

/** Asks someone by username. If they had asked first, you are friends at once. */
router.post('/', route(async (request, response) => {
  const me = request.userId!;
  const username = typeof request.body?.username === 'string' ? request.body.username.trim().toLowerCase().replace(/^@/, '').slice(0, 20) : '';
  const them = username && await User.findOne({ username }).select('name').lean();
  if (!them) return response.status(404).json({ message: 'No typist with that username. Check the spelling.' });
  const id = String(them._id);
  if (id === me) return response.status(400).json({ message: 'That’s you. Enter a friend’s username.' });
  const _id = pairOf(me, id);
  const answered = await Friend.findOneAndUpdate({ _id, from: them._id, status: { $ne: 'friends' } }, { $set: { status: 'friends', at: new Date() } });
  if (answered) return response.json({ status: 'friends', name: them.name });
  const known = await Friend.findById(_id).lean<FriendData>();
  if (known?.takenBack) await Friend.updateOne({ _id }, { $unset: { takenBack: 1 } });
  if (known) return response.json({ status: known.status === 'friends' ? 'friends' : 'asked', name: them.name });
  if (await Friend.countDocuments({ users: me, status: { $ne: 'declined' } }) >= MOST) return response.status(409).json({ message: `You can have up to ${MOST} friends and open requests.` });
  try {
    await Friend.create({ _id, users: [me, id], from: me });
  } catch (error) {
    // The other one asked at the same moment.
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  return response.status(201).json({ status: 'asked', name: them.name });
}));

router.post('/:id/:answer(accept|decline)', route(async (request, response) => {
  if (!ID.test(them(request))) return response.status(400).json({ message: 'Not a typist.' });
  const status = request.params.answer === 'accept' ? 'friends' : 'declined';
  const pair = await Friend.findOneAndUpdate({ _id: pairOf(request.userId!, them(request)), from: new mongoose.Types.ObjectId(them(request)), status: 'asked' }, { $set: { status, at: new Date() } });
  if (!pair) return response.status(410).json({ message: 'That request is gone.' });
  return response.json({ status });
}));

/** Ends a friendship, or takes back a question. */
router.delete('/:id', route(async (request, response) => {
  if (!ID.test(them(request))) return response.status(400).json({ message: 'Not a typist.' });
  // A question that was turned down stays, or it could be asked again and again.
  const _id = pairOf(request.userId!, them(request));
  await Friend.deleteOne({ _id, status: { $ne: 'declined' } });
  await Friend.updateOne({ _id, status: 'declined', from: new mongoose.Types.ObjectId(request.userId) }, { $set: { takenBack: true } });
  return response.status(204).end();
}));

export default router;
