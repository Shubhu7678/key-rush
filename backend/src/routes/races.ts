import { Router } from 'express';
import { randomUUID } from 'node:crypto';

interface Racer {
  id: string;
  name: string;
  isBot: boolean;
  progress: number;
  mistakes: number;
  wpm: number;
  typedText: string;
  finishedAt: number | null;
  botWpm?: number;
  joinedAt: number;
}

interface Race {
  id: string;
  sentence: string;
  status: 'waiting' | 'countdown' | 'racing' | 'finished';
  createdAt: number;
  startedAt: number | null;
  racers: Racer[];
}

const router = Router();
const races = new Map<string, Race>();
const waitingRaceIds: string[] = [];
const queueFallbackMs = 7000;
const maxRaceDurationMs = 180000;
// Racers see the passage for this long before anyone can type.
const countdownMs = 5000;
const racePassages = [
  'The morning train carried sleepy travelers past fields still covered in mist. A child pressed her face to the window and counted cows, while her father read the same page of his newspaper for the third time and smiled.',
  'Every great journey begins with a single uncomfortable step. You will not feel ready, and that is fine. Readiness rarely arrives before the work; it usually shows up halfway through, quietly, when you have stopped waiting for it.',
  'The old lighthouse keeper wrote the name of every passing ship in a worn leather notebook. After forty years, the pages held thousands of names, and he could still tell you which ones had waved back.',
  'Rain drummed on the tin roof of the workshop as the carpenter planed a long board of oak. Curls of wood gathered at his feet, and the whole room smelled like a forest after a storm.',
  'Learning to type well is mostly about trust. At first you look down at every key, but slowly your fingers learn the map on their own, and one day you realize your eyes have not left the screen for an hour.',
  'The market opened at dawn, and by seven the stalls were crowded with ripe peaches, warm bread, and buckets of bright flowers. Vendors called out prices while dogs wandered between the tables hoping for crumbs.',
  'A good question is often worth more than a quick answer. It slows the conversation down, invites someone else to think, and sometimes leads both people somewhere neither of them expected to go.',
  'The hikers reached the ridge just as the clouds broke apart. Below them the valley opened like a map, with a silver river winding between villages, farms, and a single white church tower.',
  'She kept a jar of buttons on her desk, each one saved from a coat or shirt that no longer existed. When she felt stuck, she would pour them out and sort them by color until the right idea appeared.',
  'Speed comes from rhythm, not from rushing. When you try to hurry, your fingers stumble and you lose more time fixing mistakes than you ever saved. Stay calm, keep a steady beat, and the speed will follow.',
  'The library was silent except for the soft turning of pages near the tall windows. Dust floated in the afternoon light, and a cat that nobody owned slept peacefully on the warmest shelf in the building.',
  'Our neighbor grew so many tomatoes last summer that she left baskets of them on every doorstep along the street. By August the whole block was making sauce, salsa, and soup, and nobody complained once.',
  'The night bus hummed along the empty road toward the sleeping town. Only three passengers remained: a nurse heading home, a student with a guitar, and an old man who knew the driver by name.',
  'Building a habit is easier when the first step is tiny. Write one sentence, walk to the corner, or practice for five minutes. Small actions repeated every day will carry you further than rare bursts of effort.',
  'The chef tasted the soup, frowned, and reached for a pinch of salt. Then a squeeze of lemon. Then a little more pepper. Cooking, she liked to say, is just a long series of small and careful corrections.',
  'Snow fell all night and covered the city in a thick white blanket. In the morning the streets were quiet, the cars were buried, and children ran outside in pajamas and boots to build the first snowman.',
  'The engineer stared at the broken machine for a long time before touching anything. Most problems, she believed, reveal themselves to people who are patient enough to look before they start to fix.',
  'Two friends sat on the harbor wall eating fish and chips from paper cones. Seagulls watched them with great interest, and every few minutes one of the bolder birds tried its luck and was shooed away.',
  'A map is never the territory. It leaves out the mud, the steep hills, the kind stranger at the crossroads, and the bakery that is only open on Tuesdays. You only learn those things by walking the road yourself.',
  'The orchestra tuned their instruments as the lights slowly dimmed. For one long second the whole hall held its breath, and then the conductor lifted his hands and the first warm note filled the room.',
  'Grandfather fixed clocks in a tiny shop with a green door. He never rushed a repair, and he never charged more than he thought was fair. People said his clocks kept better time than the ones from the factory.',
  'Mistakes are not the opposite of progress; they are part of it. Each wrong key you press teaches your hands a little more about where the right one lives. Keep going, and the errors will quietly fade away.',
  'The ferry crossed the bay as the sun dropped behind the hills. Passengers gathered at the rail with cameras and coffee, and for a few minutes even the busiest people forgot to look at their phones.',
  'Every spring the river flooded the low meadow, and every summer the meadow came back greener than before. The farmers had long ago stopped fighting it and simply planted the fields that the water could not reach.',
  'The team spent three days arguing about the design before someone suggested building a quick prototype. Within an hour they had something to test, and within a day the arguments had mostly answered themselves.',
  'A bicycle bell rang twice as the postman turned the corner. He knew every dog on the route, every gate that stuck, and which houses would invite him in for a cup of tea when the weather turned cold.',
  'The desert seemed empty at noon, but at dusk it came alive. Foxes crept from their dens, owls called from the rocks, and the sand slowly turned from gold to deep purple beneath a sky full of stars.',
  'Reading a good book is a little like traveling without leaving your chair. You visit new cities, meet strange people, and come home changed, even though your tea has only gone slightly cold.',
  'The gardener planted the oak tree knowing she would never sit in its shade. Some work is done for the people who come after us, and there is a quiet kind of joy in giving a gift you will never see opened.',
  'At the end of the race, the runner who finished last received the loudest cheer of the day. She had fallen twice, scraped both knees, and still crossed the line with her arms raised and a huge grin.',
];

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
const raceTtlMs = 30 * 60 * 1000;

function pruneRaces(now: number) {
  for (const [id, race] of races) {
    if (now - race.createdAt > raceTtlMs) races.delete(id);
  }
  for (let index = waitingRaceIds.length - 1; index >= 0; index -= 1) {
    if (!races.has(waitingRaceIds[index])) waitingRaceIds.splice(index, 1);
  }
}

function createBot(index: number, now: number): Racer {
  const botWpm = 27 + Math.floor(Math.random() * 28);
  return {
    id: `bot-${randomUUID()}`,
    name: botNames[index % botNames.length],
    isBot: true,
    progress: 0,
    mistakes: Math.floor(Math.random() * 4),
    wpm: botWpm,
    typedText: '',
    finishedAt: null,
    botWpm,
    joinedAt: now,
  };
}

function startRace(race: Race, now: number) {
  race.status = 'countdown';
  race.startedAt = now + countdownMs;
  while (race.racers.length < 4) race.racers.push(createBot(race.racers.length - 1, now));
}

function updateBots(race: Race, now: number) {
  if (race.status === 'countdown' && race.startedAt && now >= race.startedAt) race.status = 'racing';
  if (race.status !== 'racing' || !race.startedAt) return;
  if (now - race.startedAt >= maxRaceDurationMs) {
    for (const racer of race.racers) {
      if (!racer.finishedAt) racer.finishedAt = now;
    }
    race.status = 'finished';
    return;
  }
  const elapsedMinutes = (now - race.startedAt) / 60000;
  for (const racer of race.racers) {
    if (!racer.isBot || racer.finishedAt) continue;
    const targetChars = Math.floor((racer.botWpm ?? racer.wpm) * 5 * elapsedMinutes);
    racer.progress = Math.min(race.sentence.length, targetChars);
    if (racer.progress >= race.sentence.length) {
      racer.progress = race.sentence.length;
      racer.finishedAt = now;
    }
  }
  if (race.racers.every((racer) => racer.finishedAt !== null)) race.status = 'finished';
}

function serializeRace(race: Race, now: number) {
  updateBots(race, now);
  if (race.status === 'waiting' && now - race.createdAt >= queueFallbackMs) startRace(race, now);
  updateBots(race, now);
  return {
    id: race.id,
    sentence: race.sentence,
    status: race.status,
    startedAt: race.startedAt,
    countdownSeconds: race.status === 'countdown' && race.startedAt ? Math.ceil((race.startedAt - now) / 1000) : 0,
    elapsedSeconds: race.startedAt ? Math.max(0, Math.floor((now - race.startedAt) / 1000)) : 0,
    racers: race.racers.map(({ id, name, isBot, progress, mistakes, wpm, finishedAt }) => ({
      id,
      name,
      isBot,
      progress,
      mistakes,
      wpm,
      finishedAt,
    })),
  };
}

router.post('/join', (request, response) => {
  const playerName = typeof request.body?.name === 'string' ? request.body.name.trim().slice(0, 24) : '';
  const name = playerName || 'Guest';
  const now = Date.now();
  pruneRaces(now);

  while (waitingRaceIds.length) {
    const id = waitingRaceIds.shift();
    const waitingRace = id ? races.get(id) : undefined;
    if (!waitingRace || waitingRace.status !== 'waiting' || now - waitingRace.createdAt >= queueFallbackMs) continue;

    const player: Racer = {
      id: randomUUID(),
      name,
      isBot: false,
      progress: 0,
      mistakes: 0,
      wpm: 0,
      typedText: '',
      finishedAt: null,
      joinedAt: now,
    };
    waitingRace.racers.push(player);
    startRace(waitingRace, now);
    return response.status(200).json({ playerId: player.id, race: serializeRace(waitingRace, now) });
  }

  const player: Racer = {
    id: randomUUID(),
    name,
    isBot: false,
    progress: 0,
    mistakes: 0,
    wpm: 0,
    typedText: '',
    finishedAt: null,
    joinedAt: now,
  };
  const race: Race = {
    id: randomUUID(),
    sentence: createPassage(),
    status: 'waiting',
    createdAt: now,
    startedAt: null,
    racers: [player],
  };
  races.set(race.id, race);
  waitingRaceIds.push(race.id);
  return response.status(201).json({ playerId: player.id, race: serializeRace(race, now) });
});

router.get('/:raceId', (request, response) => {
  const race = races.get(request.params.raceId);
  if (!race) return response.status(404).json({ message: 'Race not found.' });
  return response.json({ race: serializeRace(race, Date.now()) });
});

router.post('/:raceId/progress', (request, response) => {
  const race = races.get(request.params.raceId);
  if (!race) return response.status(404).json({ message: 'Race not found.' });
  const playerId = typeof request.body?.playerId === 'string' ? request.body.playerId : '';
  const typedText = typeof request.body?.typedText === 'string' ? request.body.typedText.slice(0, race.sentence.length) : '';
  const racer = race.racers.find((item) => item.id === playerId && !item.isBot);
  if (!racer) return response.status(404).json({ message: 'Racer not found.' });
  updateBots(race, Date.now());
  if (race.status !== 'racing' || racer.finishedAt) return response.status(409).json({ message: 'This race has already ended.' });

  const now = Date.now();
  racer.typedText = typedText;
  racer.progress = typedText.length;
  let mistakes = 0;
  for (let index = 0; index < typedText.length; index += 1) {
    if (typedText[index] !== race.sentence[index]) mistakes += 1;
  }
  racer.mistakes = mistakes;
  const elapsedMinutes = Math.max((now - (race.startedAt ?? now)) / 60000, 1 / 60);
  let correctCharacters = 0;
  for (let index = 0; index < typedText.length; index += 1) {
    if (typedText[index] === race.sentence[index]) correctCharacters += 1;
  }
  racer.wpm = Math.round(correctCharacters / 5 / elapsedMinutes);
  if (typedText.length >= race.sentence.length) racer.finishedAt = now;
  updateBots(race, now);
  if (race.racers.every((item) => item.finishedAt !== null)) race.status = 'finished';
  return response.json({ race: serializeRace(race, now) });
});

export default router;
