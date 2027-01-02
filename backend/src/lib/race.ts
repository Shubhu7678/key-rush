import { randomUUID } from 'node:crypto';
import { RaceModel, type RaceData, type RacerData } from '../models/Race.js';
import { botSpeeds } from './bots.js';
import { passages as racePassages } from './passages.js';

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

export function createHuman(name: string, now: number, userId?: string, id: string = randomUUID()): RacerData {
  return { id, name, isBot: false, progress: 0, mistakes: 0, wpm: 0, finishedAt: null, joinedAt: now, ...(userId ? { userId } : {}) };
}

/** A bot's speed is fixed, so where it is and when it finishes follow from the clock alone. Nothing about a bot needs saving. */
function botFinishTime(race: RaceData, racer: RacerData) {
  return (race.startedAt ?? 0) + Math.ceil((race.sentence.length / 5 / (racer.botWpm ?? racer.wpm)) * 60000);
}

type Status = 'waiting' | 'countdown' | 'racing' | 'finished';

/** The race as the players see it at `now`, worked out from what is stored. */
export function viewRace(race: RaceData, now: number) {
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
  const { status, racers } = viewRace(race, now);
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
export async function startRace(race: RaceData, now: number) {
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

/** Writes a new race with a fresh passage. */
async function createRace(details: Pick<RaceData, 'startedAt' | 'racers' | 'pace' | 'gentle'>, now: number) {
  const race: RaceData = { _id: randomUUID(), sentence: shorten(createPassage()), createdAt: now, ...details };
  await RaceModel.create({ ...race, expiresAt: new Date(now + raceTtlMs) });
  return race;
}

/** Takes a seat in the oldest race still waiting. The filter only matches a race with one player, so a seat goes to one joiner. */
export function takeSeat(player: RacerData, now: number) {
  return RaceModel.findOneAndUpdate(
    { startedAt: null, createdAt: { $gt: now - queueFallbackMs }, 'racers.1': { $exists: false } },
    { $push: { racers: player } },
    { sort: { createdAt: 1 }, returnDocument: 'after' },
  ).lean<RaceData>();
}

/** Opens a race that waits for one more player. Pace and gentle only choose the bots. */
export function openRace(player: RacerData, pace: number, gentle: boolean, now: number) {
  return createRace({ startedAt: null, pace, gentle, racers: [player] }, now);
}

// Whoever asked hears the yes up to 2 seconds later, so an invited race opens a little slower.
const duelCountdownMs = 8000;

/** A race for exactly these players. It is never `waiting`, so no stranger can join it and no bots are added. */
export async function createDuel(players: Array<{ name: string; userId?: string; seat?: string }>, now: number) {
  const racers = players.map(({ name, userId, seat }) => createHuman(name.slice(0, 24), now, userId, seat));
  const race = await createRace({ startedAt: now + duelCountdownMs, racers }, now);
  return { race, seats: racers.map((racer) => racer.id) };
}

/** The race, with the waiting period closed out if nobody joined in time. */
export async function loadRace(id: string, now: number) {
  let race = await RaceModel.findById(id).lean<RaceData>();
  if (race && race.startedAt === null && now - race.createdAt >= queueFallbackMs) race = await startRace(race, now);
  return race;
}
