import mongoose from 'mongoose';
import { joinLeague, placement, standings, TIERS, weeklyXp, weekKey, weekStart, zones } from '../lib/league.js';
import { authenticate, type AuthRequest } from '../middleware/authenticate.js';
import { LeagueMember } from '../models/LeagueMember.js';
import { User } from '../models/User.js';
import { Router } from '../lib/router.js';

const router = Router();

router.get('/', authenticate, async (request: AuthRequest, response) => {
  const userId = new mongoose.Types.ObjectId(request.userId);
  const week = weekKey();
  const weekXp = (await weeklyXp([userId], week)).get(String(userId)) ?? 0;
  // Anyone who has earned XP this week belongs in a group, including runs from before leagues existed.
  const member = weekXp > 0 ? await joinLeague(userId) : await LeagueMember.findOne({ userId, week }).lean();
  const { tier: placedTier, last } = await placement(userId, week);
  const tier = member?.tier ?? placedTier;
  const table = member ? await standings(week, member.tier, member.group) : [];
  const users = await User.find({ _id: { $in: table.map((row) => row.userId) } }).select('name username country').lean();
  const byId = new Map(users.map((user) => [String(user._id), user]));

  return response.json({
    tier,
    tiers: TIERS,
    week,
    endsInSeconds: Math.max(0, Math.ceil((weekStart().getTime() + 7 * 86400000 - Date.now()) / 1000)),
    joined: Boolean(member),
    ...zones(table.length, tier),
    last,
    rows: table.map((row, index) => {
      const user = byId.get(String(row.userId));
      return { rank: index + 1, name: user?.name ?? 'Typist', username: user?.username ?? null, country: user?.country ?? null, xp: row.xp, isYou: row.userId.equals(userId) };
    }),
  });
});

export default router;
