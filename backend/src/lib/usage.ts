import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { accountOf } from '../middleware/rateLimit.js';
import { ApiUsage, CALL_KINDS, type CallKind } from '../models/ApiUsage.js';
import { User } from '../models/User.js';

/** Counts are written together this often, so counting a call does not cost a database write of its own. */
const WRITE_EVERY_MS = 10_000;
const DAY = 86_400_000;
const GUESTS = 'guests';

interface Count { day: string; who: string; total: number; refused: number; kinds: Partial<Record<CallKind, number>> }
let counts = new Map<string, Count>();
let writtenAt = Date.now();
let writing: Promise<void> | null = null;

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
const kindOf = (path: string): CallKind => CALL_KINDS.find((kind) => kind === path.split('/')[1]?.toLowerCase()) ?? 'other';

async function write() {
  const batch = [...counts.values()];
  counts = new Map();
  writtenAt = Date.now();
  // A login outlives its account by a few days, and nothing may be kept about someone who is gone.
  const ids = [...new Set(batch.map((row) => row.who))].filter((who) => who !== GUESTS && mongoose.isValidObjectId(who));
  const real = new Set((ids.length ? await User.find({ _id: { $in: ids } }).select('_id').lean() : []).map((user) => String(user._id)));
  const rows = batch.filter((row) => row.who === GUESTS || real.has(row.who));
  if (!rows.length) return;
  await ApiUsage.bulkWrite(rows.map(({ day, who, total, refused, kinds }) => ({
    updateOne: {
      filter: { _id: `${day}:${who}` },
      update: {
        $inc: { total, refused, ...Object.fromEntries(Object.entries(kinds).map(([kind, count]) => [`kinds.${kind}`, count])) },
        $setOnInsert: { day: new Date(day), ...(who === GUESTS ? {} : { userId: new mongoose.Types.ObjectId(who) }) },
      },
      upsert: true,
    },
  })), { ordered: false });
}

/** Writes down what has been counted so far. Never throws: a lost count must not fail anyone's request. */
export function saveUsage(): Promise<void> {
  if (!counts.size || mongoose.connection.readyState !== 1) return writing ?? Promise.resolve();
  writing ??= write().catch((error) => console.error('Saving call counts failed:', error)).finally(() => { writing = null; });
  return writing;
}

/** Counts every call by the account that made it. Guests are counted together, without their address. */
export function countCalls(request: Request, response: Response, next: NextFunction) {
  const { path } = request;
  // Whether the server is up is asked by the app itself, and the browser asks for permission with OPTIONS.
  if (request.method === 'OPTIONS' || path === '/health') return next();
  const who = accountOf(request) ?? GUESTS;
  response.once('finish', () => {
    const day = dayOf(Date.now());
    const key = `${day}:${who}`;
    const count = counts.get(key) ?? { day, who, total: 0, refused: 0, kinds: {} };
    const kind = kindOf(path);
    count.total += 1;
    count.kinds[kind] = (count.kinds[kind] ?? 0) + 1;
    if (response.statusCode === 429) count.refused += 1;
    counts.set(key, count);
  });
  // While this request is being answered, because Vercel may pause the server right after it.
  if (Date.now() - writtenAt >= WRITE_EVERY_MS) void saveUsage();
  next();
}

// The last counts before this server is stopped.
process.once('SIGTERM', () => {
  void Promise.race([saveUsage(), new Promise((done) => setTimeout(done, 1000))]).finally(() => process.exit(0));
});

/** The last seven days, today included, for the admin dashboard. */
export async function usageFigures(now = Date.now()) {
  await saveUsage();
  const today = dayOf(now);
  const from = dayOf(now - 6 * DAY);
  const match = { $match: { _id: { $gte: from } } };
  const perKind = Object.fromEntries(CALL_KINDS.map((kind) => [kind, { $sum: { $ifNull: [`$kinds.${kind}`, 0] } }]));
  const sums = { week: { $sum: '$total' }, today: { $sum: { $cond: [{ $gte: ['$_id', today] }, '$total', 0] } }, refused: { $sum: '$refused' }, ...perKind };
  type Row = { _id: mongoose.Types.ObjectId | null; week: number; today: number; refused: number } & Record<CallKind, number>;
  const [people, [all], [guests]] = await Promise.all([
    ApiUsage.aggregate<Row>([match, { $match: { userId: { $exists: true } } }, { $group: { _id: '$userId', ...sums } }, { $sort: { week: -1, _id: 1 } }, { $limit: 50 }]),
    ApiUsage.aggregate<Row>([match, { $group: { _id: null, ...sums } }]),
    ApiUsage.aggregate<Row>([match, { $match: { userId: { $exists: false } } }, { $group: { _id: null, ...sums } }]),
  ]);
  const names = new Map((await User.find({ _id: { $in: people.map((row) => row._id) } }).select('name email').lean()).map((user) => [String(user._id), user]));
  const view = (row?: Row) => ({
    today: row?.today ?? 0, week: row?.week ?? 0, refused: row?.refused ?? 0,
    kinds: row ? CALL_KINDS.map((kind) => ({ kind, count: row[kind] })).filter((item) => item.count > 0).sort((left, right) => right.count - left.count) : [],
  });
  return {
    all: view(all),
    guests: view(guests),
    people: people.flatMap((row) => {
      const user = names.get(String(row._id));
      return user ? [{ id: String(row._id), name: user.name, email: user.email, ...view(row) }] : [];
    }),
  };
}
