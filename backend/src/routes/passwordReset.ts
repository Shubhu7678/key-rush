import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { toAccount } from '../lib/account.js';
import { logActivity } from '../lib/activity.js';
import { reportError } from '../lib/errors.js';
import { canSendMail, sendResetEmail } from '../lib/mail.js';
import { Router } from '../lib/router.js';
import { issueToken } from '../lib/token.js';
import { PasswordReset } from '../models/PasswordReset.js';
import { User } from '../models/User.js';

const router = Router();
const forgotSchema = z.object({ email: z.string().trim().email().max(254) });
const resetSchema = z.object({ token: z.string().regex(/^[\w-]{43}$/), password: z.string().min(8).max(72) });
const RESET_MINUTES = 30;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

async function startReset(email: string) {
  const user = await User.findOne({ email }).select('_id email').lean();
  // For whoever runs the server. The visitor is never told, and the address is left out.
  if (!user) { console.log('Password reset: no account uses that email, so nothing was sent.'); return; }
  const token = randomBytes(32).toString('base64url');
  await PasswordReset.create({ _id: hashToken(token), userId: user._id, expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) });
  await sendResetEmail(user.email, token, RESET_MINUTES);
  console.log('Password reset: email sent.');
}

router.post('/forgot', async (request, response) => {
  const parsed = forgotSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Enter a valid email address.' });
  if (!canSendMail()) return response.status(503).json({ message: 'Password reset is not available right now.' });
  // The answer and how long it takes are the same with or without an account, so this cannot be used to look people up.
  await Promise.all([
    startReset(parsed.data.email.toLowerCase()).catch((error) => reportError('Reset email failed', error)),
    new Promise((done) => setTimeout(done, 2500)),
  ]);
  return response.json({ sent: true });
});

router.post('/reset', async (request, response) => {
  const parsed = resetSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Use a password with 8 to 72 characters, and the full link from the email.' });
  try {
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    // Taken out as it is read, so a link can only ever be used once.
    const reset = await PasswordReset.findOneAndDelete({ _id: hashToken(parsed.data.token), expiresAt: { $gt: new Date() } });
    const user = reset && await User.findByIdAndUpdate(reset.userId, { passwordHash, passwordChangedAt: new Date() }, { returnDocument: 'after' });
    if (!user) return response.status(400).json({ message: 'This link has expired or was already used. Ask for a new one.' });
    await PasswordReset.deleteMany({ userId: user._id });
    void logActivity('login', `${user.name} reset their password`, user._id, { who: user.name });
    return response.json({ token: issueToken(user.id), user: await toAccount(user) });
  } catch (error) {
    void reportError('Password reset failed', error);
    return response.status(500).json({ message: 'Could not change your password. Please try again.' });
  }
});

export default router;
