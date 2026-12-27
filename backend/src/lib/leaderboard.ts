import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { beats, RANKED_TESTS, type Best } from './totals.js';
import { allTotals } from './totalsStore.js';

export { RANKED_TESTS };
export type RankedSeconds = (typeof RANKED_TESTS)[number];

export interface BestEntry { userId: mongoose.Types.ObjectId; wpm: number; accuracy: number; at: Date }

/** Each player's single best run on a timed test, fastest first. */
export async function bestRuns(seconds: number, since?: Date): Promise<BestEntry[]> {
  const entries: BestEntry[] = [];
  for (const { userId, data } of await allTotals()) {
    let best: Best | undefined;
    if (since) {
      for (const day of data.days) {
        const attempt = day.best[seconds];
        if (attempt && attempt.at >= since && beats(attempt, best)) best = attempt;
      }
    } else {
      // Lesson drills ("asdf asdf") are far easier than real text, so records never include them.
      const record = data.records[`time:${seconds}`];
      if (record) best = { wpm: record.bestWpm, accuracy: record.bestAccuracy, at: record.bestAt };
    }
    if (best) entries.push({ userId, ...best });
  }
  return entries.sort((left, right) => right.wpm - left.wpm || right.accuracy - left.accuracy || left.at.getTime() - right.at.getTime());
}

export function placeIn(bests: number[], mine: number) {
  const ahead = bests.filter((wpm) => wpm > mine);
  return { rank: ahead.length + 1, total: bests.length, nextWpm: ahead.length ? Math.min(...ahead) : null };
}

/** World and country rank on every ranked test for one player. */
export async function rankingsFor(userId: mongoose.Types.ObjectId) {
  const me = await User.findById(userId).select('country').lean();
  const country = me?.country ?? null;
  const countryUserIds = country ? new Set((await User.find({ country }).select('_id').lean()).map((user) => String(user._id))) : null;
  const tests = await Promise.all(RANKED_TESTS.map(async (seconds) => {
    const bests = await bestRuns(seconds);
    const mine = bests.find((entry) => entry.userId.equals(userId))?.wpm;
    if (mine === undefined) return { seconds, best: null, world: null, country: null, players: bests.length };
    const countryBests = countryUserIds ? bests.filter((entry) => countryUserIds.has(String(entry.userId))).map((entry) => entry.wpm) : null;
    return {
      seconds,
      best: mine,
      players: bests.length,
      world: placeIn(bests.map((entry) => entry.wpm), mine),
      country: countryBests ? placeIn(countryBests, mine) : null,
    };
  }));
  return { country, tests };
}
