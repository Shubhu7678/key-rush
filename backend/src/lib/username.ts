import { User } from '../models/User.js';

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
const RESERVED = new Set(['admin', 'keyrush', 'support', 'help', 'api', 'login', 'signup', 'stats', 'learn', 'leaderboard', 'challenge', 'settings', 'me', 'null', 'undefined']);

export function isAllowedUsername(username: string) {
  return USERNAME_PATTERN.test(username) && !RESERVED.has(username);
}

function baseFrom(name: string) {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 14);
  return base.length >= 3 ? base : `typist${base}`;
}

/** Gives the user a username if they have none: their name, then name + digits until it's free. */
export async function ensureUsername(user: { _id: unknown; name: string; username?: string | null }) {
  if (user.username) return user.username;
  const base = baseFrom(user.name);
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = attempt === 0 && !RESERVED.has(base) ? base : `${base}_${Math.floor(Math.random() * (attempt < 6 ? 1000 : 100000))}`;
    if (!isAllowedUsername(candidate) || await User.exists({ username: candidate })) continue;
    try {
      await User.updateOne({ _id: user._id, username: { $exists: false } }, { $set: { username: candidate } });
      const fresh = await User.findById(user._id).select('username').lean();
      if (fresh?.username) return fresh.username;
    } catch {
      // Lost a race for this name; try the next one.
    }
  }
  return null;
}
