import { GENTLE_RACES } from '../lib/bots.js';
import { createHuman, loadRace, openRace, serializeRace, startRace, takeSeat, viewRace } from '../lib/race.js';
import { Router } from '../lib/router.js';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { RaceModel, type RaceData } from '../models/Race.js';

const router = Router();

router.post('/join', optionalAuth, async (request: AuthRequest, response) => {
  const playerName = typeof request.body?.name === 'string' ? request.body.name.trim().slice(0, 24) : '';
  const player = createHuman(playerName || 'Guest', Date.now(), request.userId);
  const now = Date.now();

  const joined = await takeSeat(player, now);
  if (joined) {
    const race = (await startRace(joined, now)) ?? joined;
    return response.status(200).json({ playerId: player.id, race: serializeRace(race, now) });
  }

  // Only used to choose bots, so the player's own word for it is good enough.
  const { wpm, races } = request.body ?? {};
  const pace = typeof wpm === 'number' && wpm > 0 && wpm <= 300 ? Math.round(wpm) : 0;
  const gentle = typeof races === 'number' && races >= 0 && races < GENTLE_RACES;
  const race = await openRace(player, pace, gentle, now);
  return response.status(201).json({ playerId: player.id, race: serializeRace(race, now) });
});

router.get('/:raceId', async (request, response) => {
  const now = Date.now();
  const race = await loadRace(String(request.params.raceId), now);
  if (!race) return response.status(404).json({ message: 'Race not found.' });
  return response.json({ race: serializeRace(race, now) });
});

router.post('/:raceId/progress', async (request, response) => {
  const now = Date.now();
  const race = await loadRace(String(request.params.raceId), now);
  if (!race) return response.status(404).json({ message: 'Race not found.' });
  const playerId = typeof request.body?.playerId === 'string' ? request.body.playerId : '';
  const typedText = typeof request.body?.typedText === 'string' ? request.body.typedText.slice(0, race.sentence.length) : '';
  if (!race.racers.some((item) => item.id === playerId && !item.isBot)) return response.status(404).json({ message: 'Racer not found.' });
  const current = viewRace(race, now);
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
});

export default router;
