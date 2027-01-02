import mongoose from 'mongoose';
import { LeagueMember } from '../models/LeagueMember.js';
import { Totals } from '../models/Totals.js';
import { isDuplicate } from './errors.js';
import { totalsFor } from './totalsStore.js';

export const TIERS = ['Bronze', 'Silver', 'Gold', 'Sapphire', 'Diamond'];
const GROUP_SIZE = 20;
const DAY = 86400000;
const WEEK = 7 * DAY;

/** Monday 00:00 UTC of the week containing `date`. */
export function weekStart(date = new Date()) {
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return new Date(midnight - ((date.getUTCDay() + 6) % 7) * DAY);
}
export const weekKey = (date = new Date()) => weekStart(date).toISOString().slice(0, 10);

/** How many move up and down in a group of this size. Small groups promote fewer and demote nobody. */
export function zones(size: number, tier: number) {
  return {
    promote: tier >= TIERS.length - 1 || size < 3 ? 0 : Math.min(5, Math.ceil(size / 4)),
    demote: tier === 0 || size < 10 ? 0 : Math.min(5, Math.floor(size / 4)),
  };
}

/** XP each of these players earned during the week that starts on `week`. */
export async function weeklyXp(userIds: mongoose.Types.ObjectId[], week: string) {
  const end = new Date(Date.parse(`${week}T00:00:00.000Z`) + WEEK).toISOString().slice(0, 10);
  // One question for the whole group, and MongoDB does the adding up.
  const rows = await Totals.aggregate<{ userId: mongoose.Types.ObjectId; xp: number }>([
    { $match: { userId: { $in: userIds } } },
    { $project: { _id: 0, userId: 1, xp: { $sum: { $map: {
      input: { $filter: { input: '$data.days', as: 'day', cond: { $and: [{ $gte: ['$$day.date', week] }, { $lt: ['$$day.date', end] }] } } },
      as: 'day',
      in: '$$day.xp',
    } } } } },
  ]);
  const xp = new Map(rows.map((row) => [String(row.userId), row.xp]));
  // Only players from before totals existed, whose totals are made here.
  await Promise.all(userIds.filter((userId) => !xp.has(String(userId))).map(async (userId) => {
    const { days } = await totalsFor(userId);
    xp.set(String(userId), days.filter((day) => day.date >= week && day.date < end).reduce((sum, day) => sum + day.xp, 0));
  }));
  return xp;
}

/** A group's members, best first. Ties go to whoever joined first. */
export async function standings(week: string, tier: number, group: number) {
  const members = await LeagueMember.find({ week, tier, group }).sort({ joinedAt: 1 }).lean();
  const xp = await weeklyXp(members.map((member) => member.userId), week);
  return members
    .map((member) => ({ userId: member.userId, xp: xp.get(String(member.userId)) ?? 0 }))
    .sort((left, right) => right.xp - left.xp);
}

/** The tier a player belongs in this week, from how they finished the last week they played. */
export async function placement(userId: mongoose.Types.ObjectId, week: string) {
  const previous = await LeagueMember.findOne({ userId, week: { $lt: week } }).sort({ week: -1 }).lean();
  if (!previous) return { tier: 0, last: null };
  const table = await standings(previous.week, previous.tier, previous.group);
  const rank = table.findIndex((row) => row.userId.equals(userId)) + 1;
  const { promote, demote } = zones(table.length, previous.tier);
  const up = rank > 0 && rank <= promote && table[rank - 1].xp > 0;
  const down = !up && rank > table.length - demote;
  const tier = previous.tier + (up ? 1 : down ? -1 : 0);
  return { tier, last: { week: previous.week, rank, size: table.length, from: previous.tier, to: tier } };
}

/** Puts a player into this week's league. Does nothing if they are already in it. */
export async function joinLeague(userId: string | mongoose.Types.ObjectId) {
  const id = new mongoose.Types.ObjectId(userId);
  const week = weekKey();
  const existing = await LeagueMember.findOne({ userId: id, week }).lean();
  if (existing) return existing;
  const { tier } = await placement(id, week);
  // Fill the emptiest-numbered group that has room, otherwise open a new one.
  const groups: Array<{ _id: number; size: number }> = await LeagueMember.aggregate([
    { $match: { week, tier } },
    { $group: { _id: '$group', size: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  const open = groups.find((group) => group.size < GROUP_SIZE);
  const group = open ? open._id : (groups[groups.length - 1]?._id ?? 0) + 1;
  try {
    return (await LeagueMember.create({ userId: id, week, tier, group })).toObject();
  } catch (error) {
    // Two runs finishing together: the other request created it first.
    if (!isDuplicate(error)) throw error;
    return LeagueMember.findOne({ userId: id, week }).lean();
  }
}
