import mongoose from 'mongoose';
import { PracticeSession } from '../models/PracticeSession.js';
import { Setting, Totals } from '../models/Totals.js';
import { addRun, emptyTotals, totalsFrom, type Run, type TotalsData } from './totals.js';
import { startTypingDays } from './typingTime.js';

export const KEPT_RUNS = 10;
export const TRIM_SETTING = 'trim-runs';
type Id = string | mongoose.Types.ObjectId;

const runsOf = async (userId: Id) => await PracticeSession.find({ userId }).lean() as unknown as Run[];

async function load(userId: Id) {
  return await Totals.findOne({ userId }).lean() as { data: TotalsData; version: number } | null;
}

/** The player's totals, worked out from their saved runs the first time they are asked for. */
export async function totalsFor(userId: Id): Promise<TotalsData> {
  const found = await load(userId);
  if (found) return found.data;
  const data = totalsFrom(await runsOf(userId));
  // Someone with no runs gets no document.
  if (!data.counted.length) return data;
  await Totals.updateOne({ userId }, { $setOnInsert: { data, version: 0 } }, { upsert: true });
  return (await load(userId))!.data;
}

/** The player's typing days. Totals from before these were kept get them worked out from what is still saved. */
export async function typingDays(userId: Id, data: TotalsData) {
  return data.typing ?? startTypingDays(data, await runsOf(userId));
}

/** Builds totals for anyone who has runs but none yet, so shared tables never leave a player out. */
export async function ensureAllTotals() {
  const [players, done] = await Promise.all([PracticeSession.distinct('userId'), Totals.distinct('userId')]);
  const have = new Set(done.map(String));
  for (const userId of players) if (!have.has(String(userId))) await totalsFor(userId as mongoose.Types.ObjectId);
}

export async function allTotals() {
  await ensureAllTotals();
  return await Totals.find().select('userId data').lean() as unknown as Array<{ userId: mongoose.Types.ObjectId; data: TotalsData }>;
}

/**
 * Adds a just-saved run. Any other recent run that an earlier failure left out is picked up too,
 * which is also why this happens before anything is trimmed.
 */
export async function countRun(userId: Id, saved: Run) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const found = await load(userId);
    if (!found) await totalsFor(userId);
    const current = found ?? (await load(userId)) ?? { data: emptyTotals(), version: 0 };
    const latest = await PracticeSession.find({ userId }).sort({ createdAt: -1 }).limit(KEPT_RUNS).lean() as unknown as Run[];
    current.data.typing = await typingDays(userId, current.data);
    let changed = false;
    for (const run of [...latest].reverse()) changed = addRun(current.data, run) || changed;
    changed = addRun(current.data, saved) || changed;
    if (!changed) return;
    const result = await Totals.updateOne({ userId, version: current.version }, { $set: { data: current.data }, $inc: { version: 1 } });
    // Nothing matched: another run was counted in between, so start again from the newer totals.
    if (result.matchedCount) return;
  }
  throw new Error('Totals could not be updated.');
}

/** Deletes all but the newest runs, once trimming has been switched on. */
export async function trimRuns(userId: Id) {
  if (!await Setting.exists({ _id: TRIM_SETTING })) return 0;
  const old = await PracticeSession.find({ userId }).sort({ createdAt: -1, _id: -1 }).skip(KEPT_RUNS).select('_id').lean();
  if (!old.length) return 0;
  const { deletedCount } = await PracticeSession.deleteMany({ _id: { $in: old.map((run) => run._id) } });
  return deletedCount;
}
