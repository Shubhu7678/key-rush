import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import { newCode } from '../lib/code.js';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { RaceModel, type RaceData } from '../models/Race.js';
import { Room, type RoomData, type RoomPlayer } from '../models/Room.js';
import { createDuel, serializeRace } from './races.js';
import { Router } from '../lib/router.js';

const router = Router();
export const ROOM_SIZE = 20;
/** Pages ask every 2 seconds. This long without asking means they have left. */
const GONE_MS = 10_000;
const KEPT_MS = 3 * 60 * 60_000;

const route = (handler: (request: AuthRequest, response: Response) => Promise<unknown>) =>
  (request: AuthRequest, response: Response, next: NextFunction) => { handler(request, response).catch(next); };
const text = (value: unknown, most: number) => (typeof value === 'string' ? value.trim().slice(0, most) : '');
const kept = () => new Date(Date.now() + KEPT_MS);
const codeOf = (request: AuthRequest) => String(request.params.code).toLowerCase().slice(0, 12);

const here = (room: RoomData, now: number) => room.players.filter((player) => now - player.seenAt < GONE_MS);

async function view(room: RoomData, me: RoomPlayer | undefined, now: number) {
  const race = room.raceId ? await RaceModel.findById(room.raceId).lean<RaceData>() : null;
  const live = race && serializeRace(race, now);
  const racing = live && live.status !== 'finished' ? new Set(live.racers.filter((racer) => !racer.finishedAt).map((racer) => racer.id)) : new Set<string>();
  const present = here(room, now);
  return {
    code: room._id,
    most: ROOM_SIZE,
    // The first one still here runs the room, so it goes on when whoever made it leaves.
    host: present[0]?.id ?? null,
    you: me?.id ?? null,
    players: room.players.filter((player) => present.includes(player) || racing.has(player.id)).map(({ id, name }) => ({ id, name, racing: racing.has(id) })),
    // Only someone with a seat in it can join in, and only before it starts.
    race: live && me && live.status === 'countdown' && live.racers.some((racer) => racer.id === me.id) ? live : null,
    underWay: racing.size > 0,
  };
}

const newPlayer = (request: AuthRequest): RoomPlayer => ({ id: randomUUID(), key: randomUUID(), name: text(request.body?.name, 24) || 'Guest', seenAt: Date.now(), ...(request.userId ? { userId: request.userId } : {}) });

router.post('/', optionalAuth, route(async (request, response) => {
  const player = newPlayer(request);
  const room = { _id: newCode(6), players: [player] };
  await Room.create({ ...room, expiresAt: kept() });
  return response.status(201).json({ seat: { id: player.id, key: player.key }, room: await view(room, player, Date.now()) });
}));

router.post('/:code/join', optionalAuth, route(async (request, response) => {
  const now = Date.now();
  const code = codeOf(request);
  // Seats of people who left are given away first.
  await Room.updateOne({ _id: code }, { $pull: { players: { seenAt: { $lt: now - 5 * 60_000 } } } });
  const player = newPlayer(request);
  const room = await Room.findOneAndUpdate(
    { _id: code, [`players.${ROOM_SIZE - 1}`]: { $exists: false } },
    { $push: { players: player }, $set: { expiresAt: kept() } },
    { returnDocument: 'after' },
  ).lean<RoomData>();
  if (!room) {
    return await Room.exists({ _id: code })
      ? response.status(409).json({ message: `This room is full. ${ROOM_SIZE} people can race together.` })
      : response.status(404).json({ message: 'This room is closed. Ask for a new link, or start your own.' });
  }
  return response.status(201).json({ seat: { id: player.id, key: player.key }, room: await view(room, player, now) });
}));

/** The room as it is now. Asking also shows that this player is still here. A POST, so the key stays out of addresses and logs. */
router.post('/:code/look', route(async (request, response) => {
  const now = Date.now();
  const key = text(request.body?.key, 64);
  const room = await Room.findOneAndUpdate({ _id: codeOf(request), 'players.key': key }, { $set: { 'players.$.seenAt': now } }, { returnDocument: 'after' }).lean<RoomData>();
  if (!room) {
    return await Room.exists({ _id: codeOf(request) })
      ? response.status(410).json({ message: 'You left this room.' })
      : response.status(404).json({ message: 'This room is closed. Ask for a new link, or start your own.' });
  }
  return response.json({ room: await view(room, room.players.find((player) => player.key === key), now) });
}));

router.post('/:code/start', route(async (request, response) => {
  const now = Date.now();
  const room = await Room.findById(codeOf(request)).lean<RoomData>();
  if (!room) return response.status(404).json({ message: 'This room is closed.' });
  const present = here(room, now);
  const me = room.players.find((player) => player.key === text(request.body?.key, 64));
  if (!me || present[0]?.id !== me.id) return response.status(403).json({ message: `Only ${present[0]?.name ?? 'the first person here'} can start the race.` });
  if (present.length < 2) return response.status(409).json({ message: 'You need one more person to race.' });
  if ((await view(room, me, now)).underWay) return response.status(409).json({ message: 'A race is still going on. Wait for it to end.' });
  const { race } = await createDuel(present.map(({ id, name, userId }) => ({ seat: id, name, userId })), now);
  // Pressed twice, only the first race is the room's.
  const taken = await Room.findOneAndUpdate(room.raceId ? { _id: room._id, raceId: room.raceId } : { _id: room._id, raceId: { $exists: false } }, { $set: { raceId: race._id, expiresAt: kept() } }, { returnDocument: 'after' }).lean<RoomData>();
  if (!taken) await RaceModel.deleteOne({ _id: race._id });
  const latest = taken ?? await Room.findById(room._id).lean<RoomData>();
  return response.json({ room: await view(latest ?? room, me, now) });
}));

router.post('/:code/leave', route(async (request, response) => {
  await Room.updateOne({ _id: codeOf(request) }, { $pull: { players: { key: text(request.body?.key, 64) } } });
  return response.status(204).end();
}));

export default router;
