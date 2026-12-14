import mongoose from 'mongoose';
import { PracticeSession } from '../models/PracticeSession.js';
import { User } from '../models/User.js';

export const RANKED_TESTS = [15, 30, 60] as const;
export type RankedSeconds = (typeof RANKED_TESTS)[number];

export interface BestEntry { userId: mongoose.Types.ObjectId; wpm: number; accuracy: number; at: Date }

/** Each player's single best run on a timed test, fastest first. */
export async function bestRuns(seconds: number, since?: Date): Promise<BestEntry[]> {
  return PracticeSession.aggregate([
    // Lesson drills ("asdf asdf") are far easier than real text, so they never rank.
    { $match: { mode: 'time', lessonId: { $not: /^lesson-/ }, timeLimitSeconds: seconds, ...(since ? { createdAt: { $gte: since } } : {}) } },
    { $sort: { wpm: -1, accuracy: -1, createdAt: 1 } },
    { $group: { _id: '$userId', wpm: { $first: '$wpm' }, accuracy: { $first: '$accuracy' }, at: { $first: '$createdAt' } } },
    { $sort: { wpm: -1, accuracy: -1, at: 1 } },
    { $project: { _id: 0, userId: '$_id', wpm: 1, accuracy: 1, at: 1 } },
  ]);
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
