import { isAdmin } from './admin.js';
import { ensureUsername } from './username.js';

/** The account as the app gets it. */
export async function toAccount(user: { _id: unknown; id?: string; name: string; email: string; username?: string | null; country?: string | null; createdAt?: Date | null; hideOnline?: boolean | null; streakReminder?: boolean | null }, provider?: string) {
  const username = await ensureUsername(user);
  return { id: String(user.id), name: user.name, email: user.email, username, country: user.country ?? null, joinedAt: user.createdAt ?? null, isAdmin: isAdmin(user.email, provider), hideOnline: Boolean(user.hideOnline), streakReminder: Boolean(user.streakReminder) };
}
