import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import mongoose from 'mongoose';
import { AWAY_AFTER_MS, ONLINE_WINDOW_MS } from '../lib/activity.js';
import { busyWith } from '../lib/busy.js';
import { authenticate, type AuthRequest } from '../middleware/authenticate.js';
import { Presence } from '../models/Presence.js';
import { RaceInvite, type InviteData } from '../models/RaceInvite.js';
import { RaceModel, type RaceData } from '../models/Race.js';
import { Totals } from '../models/Totals.js';
import { User } from '../models/User.js';
import { createDuel, serializeRace } from './races.js';
import { Router } from '../lib/router.js';

const router = Router();
router.use(authenticate);

/** How long an invite waits for an answer: long enough for the other person to finish a two minute test. */
export const INVITE_MS = 3 * 60_000;
/** The sender's page asks every 2 seconds. This long without asking means they have left. */
const SENDER_GONE_MS = 12_000;
/** After a "not now", the same person cannot be asked again straight away. */
const DECLINE_REST_MS = 60_000;

const route = (handler: (request: AuthRequest, response: Response) => Promise<unknown>) =>
  (request: AuthRequest, response: Response, next: NextFunction) => { handler(request, response).catch(next); };

const live = (now: number) => ({ status: 'pending' as const, createdAt: { $gt: now - INVITE_MS }, seenAt: { $gt: now - SENDER_GONE_MS } });

/** How long an invite stays open. */
const leftMs = (invite: InviteData, now: number) => Math.max(0, invite.createdAt + INVITE_MS - now);

/** What the sender sees: still waiting, or the answer, with their seat once it is a yes. */
async function forSender(invite: InviteData, now: number) {
  const base = { id: invite._id, name: invite.toName };
  if (invite.status === 'accepted' && invite.raceId) {
    const race = await RaceModel.findById(invite.raceId).lean<RaceData>();
    if (race) return { ...base, status: 'accepted', busy: null, playerId: invite.fromPlayer, race: serializeRace(race, now) };
  }
  if (invite.status === 'pending' && now - invite.createdAt < INVITE_MS) {
    const open = await Presence.find({ userId: invite.to, lastSeen: { $gte: new Date(now - ONLINE_WINDOW_MS) }, activeAt: { $gte: new Date(now - AWAY_AFTER_MS) } }).select('busy').lean();
    return { ...base, status: 'pending', leftMs: leftMs(invite, now), busy: open.length ? busyWith(open.map((row) => row.busy)) : 'away' };
  }
  return { ...base, status: invite.status === 'pending' ? 'expired' : invite.status, busy: null };
}

/** Says yes. The race is written first, so a sender who sees the yes always finds it. Null when the invite is no longer open. */
async function accept(inviteId: string, userId: string, now: number) {
  const open = { _id: inviteId, to: new mongoose.Types.ObjectId(userId), ...live(now) };
  const invite = await RaceInvite.findOne(open).lean<InviteData>();
  if (!invite) return null;
  const { race, seats } = await createDuel([{ name: invite.fromName, userId: String(invite.from) }, { name: invite.toName, userId: String(invite.to) }], now);
  const claimed = await RaceInvite.updateOne(open, { $set: { status: 'accepted', answeredAt: now, raceId: race._id, fromPlayer: seats[0] } });
  if (!claimed.modifiedCount) {
    await RaceModel.deleteOne({ _id: race._id });
    return null;
  }
  // Whoever says yes is no longer free for the person they had asked themselves.
  await RaceInvite.updateMany({ from: open.to, status: 'pending' }, { $set: { status: 'cancelled' } });
  return { playerId: seats[1], race: serializeRace(race, now) };
}

/** The account behind a racer, told only to someone who was in that race with them. */
async function rivalFrom(raceId: string, racerId: string, me: string) {
  const race = await RaceModel.findById(raceId).select('racers.id racers.userId').lean<RaceData>();
  if (!race?.racers.some((racer) => racer.userId === me)) return '';
  return race.racers.find((racer) => racer.id === racerId)?.userId ?? '';
}

/** Asks someone who is online to race: a person from the online list, or the rival from the race just finished. */
router.post('/', route(async (request, response) => {
  const now = Date.now();
  const me = request.userId!;
  const { raceId, racerId } = request.body ?? {};
  const rematch = typeof raceId === 'string' && typeof racerId === 'string';
  const to = rematch ? await rivalFrom(raceId, racerId, me)
    : typeof request.body?.to === 'string' && /^[a-f0-9]{24}$/.test(request.body.to) ? request.body.to : '';
  if (rematch && !to) return response.status(410).json({ message: 'That race is over. Start a new one.' });
  if (!to || to === me) return response.status(400).json({ message: 'Pick someone else to race.' });

  const [sender, target, here, refused, theirs, totals] = await Promise.all([
    User.findById(me).select('name').lean(),
    User.findById(to).select('name hideOnline').lean(),
    Presence.exists({ userId: to, lastSeen: { $gte: new Date(now - ONLINE_WINDOW_MS) } }),
    RaceInvite.exists({ from: me, to, status: 'declined', answeredAt: { $gt: now - DECLINE_REST_MS } }),
    RaceInvite.findOne({ from: to, to: me, ...live(now) }).select('_id').lean(),
    Totals.findOne({ userId: me }).select('data.bestWpm').lean(),
  ]);
  if (!sender) return response.status(401).json({ message: 'Sign in to continue.' });
  // Someone who is not in the online list cannot be found out by asking them either.
  const unlisted = target?.hideOnline && !rematch && !theirs;
  if (!target || !here || unlisted) return response.status(409).json({ message: `${target?.name ?? 'That person'} just went offline.` });
  // They had already asked: two people wanting the same race is a yes.
  const joined = theirs && await accept(String(theirs._id), me, now);
  if (joined) return response.json({ joined });
  if (refused) return response.status(409).json({ message: `${target.name} can’t race right now. Try again in a minute.` });

  // One open invite each, so nobody can be promised to two people.
  await RaceInvite.updateMany({ from: me, status: 'pending' }, { $set: { status: 'cancelled' } });
  const invite: InviteData = {
    _id: randomUUID(), from: new mongoose.Types.ObjectId(me), to: new mongoose.Types.ObjectId(to), fromName: sender.name, toName: target.name,
    fromWpm: Math.round((totals?.data as { bestWpm?: number } | undefined)?.bestWpm ?? 0), status: 'pending', createdAt: now, seenAt: now, rematch,
  };
  await RaceInvite.create({ ...invite, expiresAt: new Date(now + 2 * INVITE_MS) });
  return response.status(201).json({ invite: await forSender(invite, now) });
}));

/** The invite waiting for this player, if there is one. The person who asked first comes first. */
router.get('/incoming', route(async (request, response) => {
  const now = Date.now();
  const invite = await RaceInvite.findOne({ to: request.userId, ...live(now) }).sort({ createdAt: 1 }).lean<InviteData>();
  return response.json({ invite: invite ? { id: invite._id, name: invite.fromName, wpm: invite.fromWpm, rematch: Boolean(invite.rematch), leftMs: leftMs(invite, now) } : null });
}));

/** The sender waiting for an answer. Asking also shows that they are still there. */
router.get('/:id', route(async (request, response) => {
  const now = Date.now();
  const invite = await RaceInvite.findOneAndUpdate({ _id: request.params.id, from: request.userId }, { $set: { seenAt: now } }, { returnDocument: 'after' }).lean<InviteData>();
  if (!invite) return response.status(404).json({ message: 'Invite not found.' });
  return response.json({ invite: await forSender(invite, now) });
}));

router.post('/:id/accept', route(async (request, response) => {
  const joined = await accept(String(request.params.id), request.userId!, Date.now());
  if (!joined) return response.status(410).json({ message: 'That invite is over.' });
  return response.json({ joined });
}));

router.post('/:id/decline', route(async (request, response) => {
  await RaceInvite.updateOne({ _id: request.params.id, to: request.userId, status: 'pending' }, { $set: { status: 'declined', answeredAt: Date.now() } });
  return response.status(204).end();
}));

/** Takes an invite back. If the yes came first, the answer carries the race, so nobody is left alone in it. */
router.post('/:id/cancel', route(async (request, response) => {
  const mine = { _id: request.params.id, from: request.userId };
  await RaceInvite.updateOne({ ...mine, status: 'pending' }, { $set: { status: 'cancelled' } });
  const invite = await RaceInvite.findOne(mine).lean<InviteData>();
  if (!invite) return response.status(404).json({ message: 'Invite not found.' });
  return response.json({ invite: await forSender(invite, Date.now()) });
}));

export default router;
