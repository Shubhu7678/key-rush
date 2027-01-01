import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { botSpeeds, GENTLE_RACES } from '../lib/bots.js';
import { passages as racePassages } from '../lib/passages.js';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { RaceModel, type RaceData, type RacerData } from '../models/Race.js';
import { Router } from '../lib/router.js';

const router = Router();
const queueFallbackMs = 7000;
const maxRaceDurationMs = 180000;
// Racers see the passage for this long before anyone can type.
const countdownMs = 5000;
const raceTtlMs = 30 * 60 * 1000;

// A race is a sprint: whole sentences from the start of a passage, only until there is enough to type.
const raceLength = 60;
function shorten(passage: string) {
  const sentences = passage.match(/[^.!?]+[.!?]+/g) ?? [passage];
  return sentences.reduce((text, sentence) => (text.length < raceLength ? text + sentence : text), '').trim();
}

// Races work through every passage in a shuffled order before any of them comes round again,
// and a new round holds back the most recent ones so they never reappear a few races later.
const recentPassageCount = 15;
let passageDeck: string[] = [];
const recentPassages: string[] = [];
function createPassage() {
  if (!passageDeck.length) {
    passageDeck = [...racePassages];
    for (let index = passageDeck.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [passageDeck[index], passageDeck[swap]] = [passageDeck[swap], passageDeck[index]];
    }
    // The deck is dealt from the end, so recent passages go to the front.
    passageDeck.sort((left, right) => Number(recentPassages.includes(right)) - Number(recentPassages.includes(left)));
  }
  const passage = passageDeck.pop() ?? racePassages[0];
  recentPassages.push(passage);
  if (recentPassages.length > recentPassageCount) recentPassages.shift();
  return passage;
}

const botNames = ['Milo', 'Nova', 'Pip'];

/** Express 4 does not catch a rejected promise, so a failed database call would leave the request hanging. */
const route = (handler: (request: Request, response: Response) => Promise<unknown>) =>
  (request: Request, response: Response, next: NextFunction) => { handler(request, response).catch(next); };

function createBot(index: number, now: number, botWpm: number): RacerData {
  return {
    id: `bot-${randomUUID()}`,
    name: botNames[index % botNames.length],
    isBot: true,
    progress: 0,
    mistakes: Math.floor(Math.random() * 4),
    wpm: botWpm,
    finishedAt: null,
    botWpm,
    joinedAt: now,
  };
}

function createHuman(name: string, now: number, userId?: string, id: string = randomUUID()): RacerData {
  return { id, name, isBot: false, progress: 0, mistakes: 0, wpm: 0, finishedAt: null, joinedAt: now, ...(userId ? { userId } : {}) };
}

/** A bot's speed is fixed, so where it is and when it finishes follow from the clock alone. Nothing about a bot needs saving. */
function botFinishTime(race: RaceData, racer: RacerData) {
  return (race.startedAt ?? 0) + Math.ceil((race.sentence.length / 5 / (racer.botWpm ?? racer.wpm)) * 60000);
}

type Status = 'waiting' | 'countdown' | 'racing' | 'finished';

/** The race as the players see it at `now`, worked out from what is stored. */
function view(race: RaceData, now: number) {
  const startedAt = race.startedAt;
  const cutoff = startedAt === null ? null : startedAt + maxRaceDurationMs;
  const racers = race.racers.map((racer) => {
    if (startedAt === null || now < startedAt) return racer;
    let { progress, finishedAt } = racer;
    if (racer.isBot) {
      const finishesAt = botFinishTime(race, racer);
      if (now >= finishesAt) { progress = race.sentence.length; finishedAt = finishesAt; }
      else progress = Math.min(race.sentence.length, Math.floor((racer.botWpm ?? racer.wpm) * 5 * ((now - startedAt) / 60000)));
    }
    // Nobody is left running past the time limit.
    if (!finishedAt && cutoff !== null && now >= cutoff) finishedAt = cutoff;
    return { ...racer, progress, finishedAt };
  });
  let status: Status = 'waiting';
  if (startedAt !== null) status = now < startedAt ? 'countdown' : racers.every((racer) => racer.finishedAt !== null) ? 'finished' : 'racing';
  return { status, racers };
}

export function serializeRace(race: RaceData, now: number) {
  const { status, racers } = view(race, now);
  return {
    id: race._id,
    sentence: race.sentence,
    status,
    startedAt: race.startedAt,
    countdownSeconds: status === 'countdown' && race.startedAt ? Math.ceil((race.startedAt - now) / 1000) : 0,
    elapsedSeconds: race.startedAt ? Math.max(0, Math.floor((now - race.startedAt) / 1000)) : 0,
    racers: racers.map(({ id, name, isBot, progress, mistakes, wpm, finishedAt, userId }) => ({ id, name, isBot, progress, mistakes, wpm, finishedAt, hasAccount: Boolean(userId) })),
  };
}

/** Opens the countdown and fills the empty lanes with bots. Only the first caller wins, so two requests cannot start it twice. */
async function startRace(race: RaceData, now: number) {
  const bots: RacerData[] = [];
  const speeds = botSpeeds(race.pace ?? 0, race.gentle ?? false);
  while (race.racers.length + bots.length < 4) {
    const index = race.racers.length + bots.length - 1;
    bots.push(createBot(index, now, speeds[index % speeds.length]));
  }
  const startedAt = now + countdownMs;
  const started = await RaceModel.findOneAndUpdate(
    { _id: race._id, startedAt: null, racers: { $size: race.racers.length } },
    { $set: { startedAt }, $push: { racers: { $each: bots } } },
    { returnDocument: 'after' },
  ).lean<RaceData>();
  // Someone else started it, or a player joined meanwhile: read what is stored now.
  return started ?? RaceModel.findById(race._id).lean<RaceData>();
}

// Whoever asked hears the yes up to 2 seconds later, so an invited race opens a little slower.
const duelCountdownMs = 8000;

/** A race for exactly these players. It is never `waiting`, so no stranger can join it and no bots are added. */
export async function createDuel(players: Array<{ name: string; userId?: string; seat?: string }>, now: number) {
  const racers = players.map(({ name, userId, seat }) => createHuman(name.slice(0, 24), now, userId, seat));
  const race: RaceData = { _id: randomUUID(), sentence: shorten(createPassage()), createdAt: now, startedAt: now + duelCountdownMs, racers };
  await RaceModel.create({ ...race, expiresAt: new Date(now + raceTtlMs) });
  return { race, seats: racers.map((racer) => racer.id) };
}

/** The race, with the waiting period closed out if nobody joined in time. */
async function loadRace(id: string, now: number) {
  let race = await RaceModel.findById(id).lean<RaceData>();
  if (race && race.startedAt === null && now - race.createdAt >= queueFallbackMs) race = await startRace(race, now);
  return race;
}

router.post('/join', optionalAuth, route(async (request: AuthRequest, response) => {
  const playerName = typeof request.body?.name === 'string' ? request.body.name.trim().slice(0, 24) : '';
  const player = createHuman(playerName || 'Guest', Date.now(), request.userId);
  const now = Date.now();

  // Take a seat in the oldest race still waiting. The filter only matches a race with one player, so a seat goes to one joiner.
  const joined = await RaceModel.findOneAndUpdate(
    { startedAt: null, createdAt: { $gt: now - queueFallbackMs }, 'racers.1': { $exists: false } },
    { $push: { racers: player } },
    { sort: { createdAt: 1 }, returnDocument: 'after' },
  ).lean<RaceData>();
  if (joined) {
    const race = (await startRace(joined, now)) ?? joined;
    return response.status(200).json({ playerId: player.id, race: serializeRace(race, now) });
  }

  // Only used to choose bots, so the player's own word for it is good enough.
  const { wpm, races } = request.body ?? {};
  const pace = typeof wpm === 'number' && wpm > 0 && wpm <= 300 ? Math.round(wpm) : 0;
  const gentle = typeof races === 'number' && races >= 0 && races < GENTLE_RACES;
  const race: RaceData = { _id: randomUUID(), sentence: shorten(createPassage()), createdAt: now, startedAt: null, pace, gentle, racers: [player] };
  await RaceModel.create({ ...race, expiresAt: new Date(now + raceTtlMs) });
  return response.status(201).json({ playerId: player.id, race: serializeRace(race, now) });
}));

router.get('/:raceId', route(async (request, response) => {
  const now = Date.now();
  const race = await loadRace(String(request.params.raceId), now);
  if (!race) return response.status(404).json({ message: 'Race not found.' });
  return response.json({ race: serializeRace(race, now) });
}));

router.post('/:raceId/progress', route(async (request, response) => {
  const now = Date.now();
  const race = await loadRace(String(request.params.raceId), now);
  if (!race) return response.status(404).json({ message: 'Race not found.' });
  const playerId = typeof request.body?.playerId === 'string' ? request.body.playerId : '';
  const typedText = typeof request.body?.typedText === 'string' ? request.body.typedText.slice(0, race.sentence.length) : '';
  if (!race.racers.some((item) => item.id === playerId && !item.isBot)) return response.status(404).json({ message: 'Racer not found.' });
  const current = view(race, now);
  const racer = current.racers.find((item) => item.id === playerId)!;
  if (current.status === 'countdown') return response.status(409).json({ message: 'The race has not started yet.' });
  // Updates can arrive out of order: one sent a moment before the last letter may land after it.
  // That is not an error for the player, so answer with the race as it stands and change nothing.
  if (current.status !== 'racing' || racer.finishedAt) return response.json({ race: serializeRace(race, now) });

  let mistakes = 0;
  let correctCharacters = 0;
  for (let index = 0; index < typedText.length; index += 1) {
    if (typedText[index] === race.sentence[index]) correctCharacters += 1;
    else mistakes += 1;
  }
  const elapsedMinutes = Math.max((now - (race.startedAt ?? now)) / 60000, 1 / 60);
  const update = {
    progress: typedText.length,
    mistakes,
    wpm: Math.round(correctCharacters / 5 / elapsedMinutes),
    finishedAt: typedText.length >= race.sentence.length ? now : null,
  };
  // Nobody types this fast, so the text was pasted or sent by a script.
  if (update.wpm > 300) return response.json({ race: serializeRace(race, now) });
  // Only this player's own entry is written, so a poll or another racer's update cannot overwrite it.
  // The filter skips a racer who has already finished, so a late update can never take a finish back.
  const saved = await RaceModel.findOneAndUpdate(
    { _id: race._id, racers: { $elemMatch: { id: playerId, finishedAt: null } } },
    { $set: { 'racers.$.progress': update.progress, 'racers.$.mistakes': update.mistakes, 'racers.$.wpm': update.wpm, 'racers.$.finishedAt': update.finishedAt } },
    { returnDocument: 'after' },
  ).lean<RaceData>();
  return response.json({ race: serializeRace(saved ?? (await RaceModel.findById(race._id).lean<RaceData>()) ?? race, now) });
}));

export default router;
