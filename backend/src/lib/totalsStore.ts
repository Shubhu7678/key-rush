import mongoose from 'mongoose';
import { PracticeSession } from '../models/PracticeSession.js';
import { Setting, Totals } from '../models/Totals.js';
import { User } from '../models/User.js';
import { addRun, dayOf, emptyTotals, RANKED_TESTS, totalsFrom, type Best, type Day, type Run, type TotalsData } from './totals.js';
import { shared } from './shared.js';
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

// Saving a run makes the totals, so this only finds players from before totals existed or after a failure.
const complete = shared(5 * 60_000, ensureAllTotals);

/** What the admin figures need from each player, up to 15 seconds old. */
export type PlayerFigures = Pick<TotalsData, 'runs' | 'durationSeconds' | 'wpmSum' | 'bestWpm' | 'accuracySum' | 'lastAt' | 'kinds' | 'days'> & { race: { races: number } };
const figures = shared(15_000, async () => {
  await complete.get();
  const fields = ['runs', 'durationSeconds', 'wpmSum', 'bestWpm', 'accuracySum', 'lastAt', 'kinds', 'days.date', 'days.runs', 'race.races'];
  return await Totals.find().select(['userId', ...fields.map((field) => `data.${field}`)].join(' ')).lean() as unknown as Array<{ userId: mongoose.Types.ObjectId; data: PlayerFigures }>;
});
export const allFigures = () => figures.get();

/** What the shared tables need from one player. */
export interface RankRow { userId: mongoose.Types.ObjectId; country: string | null; records: Record<string, Best | undefined>; days: Day[] }
const DAY = 86_400_000;
/** The weekly table looks back 7 days, which can touch 8 calendar days. */
const recentFrom = () => dayOf(new Date(Date.now() - 8 * DAY));

const ranks = shared(15_000, async () => {
  await complete.get();
  const record = (seconds: number) => {
    const from = `$data.records.time:${seconds}`;
    return { wpm: `${from}.bestWpm`, accuracy: `${from}.bestAccuracy`, at: `${from}.bestAt` };
  };
  const [rows, users] = await Promise.all([
    Totals.aggregate<{ userId: mongoose.Types.ObjectId; records: Record<string, Partial<Best>>; days: Day[] }>([{ $project: {
      _id: 0,
      userId: 1,
      records: Object.fromEntries(RANKED_TESTS.map((seconds) => [`t${seconds}`, record(seconds)])),
      days: { $filter: { input: '$data.days', as: 'day', cond: { $gte: ['$$day.date', recentFrom()] } } },
    } }]),
    User.find({ country: { $type: 'string' } }).select('country').lean(),
  ]);
  const countries = new Map(users.map((user) => [String(user._id), user.country ?? null]));
  return rows.map((row): RankRow => ({
    userId: row.userId,
    country: countries.get(String(row.userId)) ?? null,
    records: Object.fromEntries(RANKED_TESTS.map((seconds) => {
      const best = row.records[`t${seconds}`];
      return [seconds, best?.at ? best as Best : undefined];
    })),
    days: row.days ?? [],
  }));
});

/** Every player's rank row, up to 15 seconds old, apart from `fresh`: that player's own is read now, so a new result shows at once. */
export async function rankRows(fresh?: Id): Promise<RankRow[]> {
  if (!fresh) return ranks.get();
  const [rows, data, user] = await Promise.all([ranks.get(), totalsFor(fresh), User.findById(fresh).select('country').lean()]);
  const others = rows.filter((row) => String(row.userId) !== String(fresh));
  if (!user || !data.counted.length) return others;
  const records = Object.fromEntries(RANKED_TESTS.map((seconds) => {
    const best = data.records[`time:${seconds}`];
    return [seconds, best && { wpm: best.bestWpm, accuracy: best.bestAccuracy, at: best.bestAt }];
  }));
  return [...others, { userId: user._id as mongoose.Types.ObjectId, country: user.country ?? null, records, days: data.days }];
}

/** After an account is deleted, so it leaves the tables straight away. */
export function forgetTables() { ranks.forget(); figures.forget(); }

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
