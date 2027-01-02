import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { toAccount } from '../lib/account.js';
import { logActivity } from '../lib/activity.js';
import { isAdmin } from '../lib/admin.js';
import { isDuplicate, reportError } from '../lib/errors.js';
import { canSendMail, mailIsDown, sendSignupCode } from '../lib/mail.js';
import { Router } from '../lib/router.js';
import { issueToken } from '../lib/token.js';
import { PendingSignup } from '../models/PendingSignup.js';
import { User } from '../models/User.js';

const router = Router();
const signupSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72),
});
const signupIdSchema = z.string().regex(/^[\w-]{43}$/);
const verifySchema = z.object({ signupId: signupIdSchema, code: z.string().trim().regex(/^\d{6}$/) });
const resendSchema = z.object({ signupId: signupIdSchema });

const CODE_MINUTES = 10;
const CODE_TRIES = 5;
const CODE_SENDS = 4;
const RESEND_SECONDS = 30;
/** Said when the mail service itself is down, rather than the address being wrong. */
const MAIL_DOWN = 'We can’t send emails right now. Try again in a few minutes, or continue with Google.';

const newCode = () => String(randomInt(1_000_000)).padStart(6, '0');
/** Six digits are quickly guessed from a plain hash, so this one also needs the server's secret. */
const hashCode = (signupId: string, code: string) => createHmac('sha256', process.env.JWT_SECRET ?? '').update(`${signupId}:${code}`).digest('hex');
const codeExpiry = () => new Date(Date.now() + CODE_MINUTES * 60_000);

router.post('/signup', async (request, response) => {
  const parsed = signupSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Enter a name, valid email, and password with at least 8 characters.' });

  try {
    const email = parsed.data.email.toLowerCase();
    if (await User.exists({ email })) return response.status(409).json({ message: 'An account already exists for this email.' });
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    // Without mail settings no code can arrive, so the account is made straight away.
    if (canSendMail()) {
      const signupId = randomBytes(32).toString('base64url');
      const code = newCode();
      await PendingSignup.create({ _id: signupId, name: parsed.data.name, email, passwordHash, codeHash: hashCode(signupId, code), sentAt: new Date(), expiresAt: codeExpiry() });
      try {
        await sendSignupCode(email, code, CODE_MINUTES);
      } catch (error) {
        void reportError('Sign-up code failed', error);
        await PendingSignup.deleteOne({ _id: signupId });
        return response.status(502).json({ message: mailIsDown(error) ? MAIL_DOWN : 'We could not send a code to that email. Check the address and try again.' });
      }
      return response.status(202).json({ signupId });
    }
    if (isAdmin(email)) return response.status(403).json({ message: 'Use “Continue with Google” for this email.' });
    const user = await User.create({ name: parsed.data.name, email, passwordHash });
    void logActivity('signup', `${user.name} signed up with email`, user._id, { who: user.name });
    return response.status(201).json({
      token: issueToken(user.id),
      user: await toAccount(user),
    });
  } catch (error) {
    if (isDuplicate(error)) return response.status(409).json({ message: 'An account already exists for this email.' });
    void reportError('Signup failed', error);
    return response.status(500).json({ message: 'Could not create your account. Please try again.' });
  }
});

router.post('/signup/verify', async (request, response) => {
  const parsed = verifySchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Enter the 6 digits from the email.' });
  const { signupId, code } = parsed.data;
  try {
    // The try is counted before the code is looked at, so sending many at once gives no extra guesses.
    const pending = await PendingSignup.findOneAndUpdate(
      { _id: signupId, expiresAt: { $gt: new Date() }, tries: { $lt: CODE_TRIES } },
      { $inc: { tries: 1 } },
      { returnDocument: 'after' },
    ).lean();
    if (!pending) return response.status(400).json({ message: 'This code no longer works. Send a new one.' });
    if (!timingSafeEqual(Buffer.from(pending.codeHash), Buffer.from(hashCode(signupId, code)))) {
      return response.status(400).json({ message: pending.tries >= CODE_TRIES ? 'Too many wrong codes. Send a new one.' : 'That code is not right. Check the newest email.' });
    }
    const user = await User.create({ name: pending.name, email: pending.email, passwordHash: pending.passwordHash });
    await PendingSignup.deleteMany({ email: pending.email });
    void logActivity('signup', `${user.name} signed up with email`, user._id, { who: user.name });
    return response.status(201).json({ token: issueToken(user.id), user: await toAccount(user) });
  } catch (error) {
    if (isDuplicate(error)) return response.status(409).json({ message: 'An account already exists for this email. Sign in instead.' });
    void reportError('Sign-up check failed', error);
    return response.status(500).json({ message: 'Could not create your account. Please try again.' });
  }
});

router.post('/signup/resend', async (request, response) => {
  const parsed = resendSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Please fill in the sign-up form again.' });
  const { signupId } = parsed.data;
  const code = newCode();
  const now = Date.now();
  try {
    // One step, so several clicks at once still send a single email.
    const pending = await PendingSignup.findOneAndUpdate(
      { _id: signupId, expiresAt: { $gt: new Date(now) }, sends: { $lt: CODE_SENDS }, sentAt: { $lte: new Date(now - RESEND_SECONDS * 1000) } },
      { $set: { codeHash: hashCode(signupId, code), tries: 0, sentAt: new Date(now), expiresAt: codeExpiry() }, $inc: { sends: 1 } },
      { returnDocument: 'after' },
    ).lean();
    if (!pending) {
      const waiting = await PendingSignup.exists({ _id: signupId, expiresAt: { $gt: new Date(now) }, sends: { $lt: CODE_SENDS } });
      return waiting
        ? response.status(429).json({ message: 'Please wait a few seconds before asking again.' })
        : response.status(400).json({ message: 'Please go back and fill in the sign-up form again.' });
    }
    await sendSignupCode(pending.email, code, CODE_MINUTES);
    return response.json({ sent: true });
  } catch (error) {
    void reportError('Sign-up code failed', error);
    return response.status(502).json({ message: mailIsDown(error) ? MAIL_DOWN : 'We could not send a new code. Please try again.' });
  }
});

export default router;
