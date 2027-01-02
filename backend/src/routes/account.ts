import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { toAccount } from '../lib/account.js';
import { logActivity } from '../lib/activity.js';
import { deleteAccount } from '../lib/deleteAccount.js';
import { reportError } from '../lib/errors.js';
import { Router } from '../lib/router.js';
import { issueToken, RENEW_AFTER_SECONDS } from '../lib/token.js';
import { GOAL_MINUTES } from '../lib/typingTime.js';
import { isAllowedUsername } from '../lib/username.js';
import { authenticate, type AuthRequest } from '../middleware/authenticate.js';
import { User } from '../models/User.js';

const router = Router();
const profileSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/).optional(),
  username: z.string().trim().toLowerCase().optional(),
  dailyMinutes: z.number().refine((value) => GOAL_MINUTES.includes(value as never)).optional(),
  hideOnline: z.boolean().optional(),
  streakReminder: z.boolean().optional(),
  timeZone: z.string().max(60).optional(),
}).refine((value) => value.name || value.country || value.username || value.dailyMinutes || value.hideOnline !== undefined || value.streakReminder !== undefined, { message: 'Nothing to update.' });

router.get('/me', authenticate, async (request: AuthRequest, response) => {
  const user = await User.findById(request.userId).select('name email username country createdAt passwordChangedAt hideOnline streakReminder');
  if (!user) return response.status(404).json({ message: 'Account not found.' });
  // The app asks this each time it opens, so a password reset signs other devices out.
  if (user.passwordChangedAt && (request.signedInAt ?? 0) < Math.floor(user.passwordChangedAt.getTime() / 1000)) return response.status(401).json({ message: 'Your password was changed. Please sign in again.' });
  const isOld = Date.now() / 1000 - (request.signedInAt ?? 0) >= RENEW_AFTER_SECONDS;
  return response.json({
    user: await toAccount(user, request.authProvider),
    ...(isOld ? { token: issueToken(user.id, request.authProvider === 'google' ? 'google' : 'password') } : {}),
  });
});

router.patch('/me', authenticate, async (request: AuthRequest, response) => {
  const parsed = profileSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Nothing valid to update.' });
  const { name, country, username, dailyMinutes, hideOnline, streakReminder, timeZone } = parsed.data;
  if (username !== undefined && !isAllowedUsername(username)) {
    return response.status(400).json({ message: 'Use 3–20 lowercase letters, numbers or underscores.' });
  }
  if (username && await User.exists({ username, _id: { $ne: request.userId } })) {
    return response.status(409).json({ message: 'That username is taken.' });
  }
  const user = await User.findByIdAndUpdate(
    request.userId,
    { ...(name ? { name } : {}), ...(country ? { country: country.toUpperCase() } : {}), ...(username ? { username } : {}), ...(dailyMinutes ? { dailyMinutes } : {}), ...(hideOnline === undefined ? {} : { hideOnline }),
      ...(streakReminder === undefined ? {} : { streakReminder, ...(timeZone ? { timeZone } : {}) }) },
    { returnDocument: 'after' },
  ).select('name email username country createdAt hideOnline streakReminder');
  if (!user) return response.status(404).json({ message: 'Account not found.' });
  return response.json({ user: await toAccount(user, request.authProvider) });
});

/** Deletes the account and everything in it. Whoever has a password must give it, so an open laptop is not enough. */
router.delete('/me', authenticate, async (request: AuthRequest, response) => {
  if (request.body?.confirm !== 'DELETE') return response.status(400).json({ message: 'Type DELETE to confirm.' });
  try {
    const user = await User.findById(request.userId).select('+passwordHash email');
    if (!user) return response.status(404).json({ message: 'Account not found.' });
    if (user.passwordHash) {
      const password = typeof request.body?.password === 'string' ? request.body.password.slice(0, 72) : '';
      if (!password) return response.status(403).json({ message: 'Enter your password as well.' });
      if (!await bcrypt.compare(password, user.passwordHash)) return response.status(403).json({ message: 'That password is not right.' });
    }
    await deleteAccount(user);
    void logActivity('login', 'Someone deleted their account');
    return response.json({ deleted: true });
  } catch (error) {
    void reportError('Deleting an account failed', error);
    return response.status(500).json({ message: 'Could not delete everything. Please try again.' });
  }
});

export default router;
