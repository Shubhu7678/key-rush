import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { authenticate, type AuthRequest } from '../middleware/authenticate.js';
import { PasswordReset } from '../models/PasswordReset.js';
import { PendingSignup } from '../models/PendingSignup.js';
import { User } from '../models/User.js';
import { canSendMail, mailIsDown, sendResetEmail, sendSignupCode } from '../lib/mail.js';
import { deleteAccount } from '../lib/deleteAccount.js';
import { canRemind, REMINDER_HOUR_UTC } from '../lib/reminders.js';
import { isAdmin } from '../lib/admin.js';
import { logActivity } from '../lib/activity.js';
import { GOAL_MINUTES } from '../lib/typingTime.js';
import { ensureUsername, isAllowedUsername } from '../lib/username.js';
import { reportError } from '../lib/errors.js';
import { Resting, steady } from '../lib/steady.js';
import { Router } from '../lib/router.js';

const router = Router();
const signupSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72),
});
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72),
});
const googleSchema = z.object({
  credential: z.string().min(1).max(8192),
});
const forgotSchema = z.object({ email: z.string().trim().email().max(254) });
const resetSchema = z.object({ token: z.string().regex(/^[\w-]{43}$/), password: z.string().min(8).max(72) });
const RESET_MINUTES = 30;
const signupIdSchema = z.string().regex(/^[\w-]{43}$/);
const verifySchema = z.object({ signupId: signupIdSchema, code: z.string().trim().regex(/^\d{6}$/) });
const resendSchema = z.object({ signupId: signupIdSchema });
const CODE_MINUTES = 10;
const MAIL_DOWN = 'We can’t send emails right now. Try again in a few minutes, or continue with Google.';
const CODE_TRIES = 5;
const CODE_SENDS = 4;
const RESEND_SECONDS = 30;
const newCode = () => String(randomInt(1_000_000)).padStart(6, '0');
/** Six digits are quickly guessed from a plain hash, so this one also needs the server's secret. */
const hashCode = (signupId: string, code: string) => createHmac('sha256', process.env.JWT_SECRET ?? '').update(`${signupId}:${code}`).digest('hex');
const codeExpiry = () => new Date(Date.now() + CODE_MINUTES * 60_000);
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const googleClient = new OAuth2Client();
const google = steady('Google sign-in');
/** Google's keys could not be fetched. That says nothing about the person signing in. */
const googleIsDown = (error: unknown) => error instanceof Resting || (error instanceof Error && error.message.startsWith('Failed to retrieve verification certificates'));
const profileSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/).optional(),
  username: z.string().trim().toLowerCase().optional(),
  dailyMinutes: z.number().refine((value) => GOAL_MINUTES.includes(value as never)).optional(),
  hideOnline: z.boolean().optional(),
  streakReminder: z.boolean().optional(),
  timeZone: z.string().max(60).optional(),
}).refine((value) => value.name || value.country || value.username || value.dailyMinutes || value.hideOnline !== undefined || value.streakReminder !== undefined, { message: 'Nothing to update.' });

async function toAccount(user: { _id: unknown; id?: string; name: string; email: string; username?: string | null; country?: string | null; createdAt?: Date | null; hideOnline?: boolean | null; streakReminder?: boolean | null }, provider?: string) {
  const username = await ensureUsername(user);
  return { id: String(user.id), name: user.name, email: user.email, username, country: user.country ?? null, joinedAt: user.createdAt ?? null, isAdmin: isAdmin(user.email, provider), hideOnline: Boolean(user.hideOnline), streakReminder: Boolean(user.streakReminder) };
}

/** A login is renewed at most once a day, so eight days always leaves seven full days to come back. */
const LOGIN_DAYS = 8;
const RENEW_AFTER_SECONDS = 24 * 60 * 60;

function issueToken(userId: string, via: 'password' | 'google' = 'password') {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not configured');
  return jwt.sign({ via }, secret, { subject: userId, expiresIn: `${LOGIN_DAYS}d` });
}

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
    const user = await User.create({ name: parsed.data.name, email, passwordHash });
    void logActivity('signup', `${user.name} signed up with email`, user._id, { who: user.name });
    return response.status(201).json({
      token: issueToken(user.id),
      user: await toAccount(user),
    });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return response.status(409).json({ message: 'An account already exists for this email.' });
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
    if ((error as { code?: number }).code === 11000) return response.status(409).json({ message: 'An account already exists for this email. Sign in instead.' });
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

router.post('/login', async (request, response) => {
  const parsed = loginSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Enter a valid email and password.' });

  try {
    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select('+passwordHash');
    if (!user?.passwordHash || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return response.status(401).json({ message: 'Email or password is incorrect.' });
    }
    return response.json({
      token: (void logActivity('login', `${user.name} signed in`, user._id, { who: user.name }), issueToken(user.id)),
      user: await toAccount(user),
    });
  } catch (error) {
    void reportError('Login failed', error);
    return response.status(500).json({ message: 'Could not sign you in. Please try again.' });
  }
});

router.post('/google', async (request, response) => {
  const parsed = googleSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'A valid Google sign-in credential is required.' });

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    console.error('Google sign-in is unavailable: GOOGLE_CLIENT_ID is not configured.');
    return response.status(503).json({ message: 'Google sign-in is not configured yet.' });
  }

  let claims;
  try {
    const check = () => googleClient.verifyIdToken({ idToken: parsed.data.credential, audience: clientId });
    const ticket = await google.run(() => check().catch((error) => { if (googleIsDown(error)) return check(); throw error; }), googleIsDown);
    claims = ticket.getPayload();
  } catch (error) {
    if (googleIsDown(error)) {
      void reportError('Google could not be reached', error);
      return response.status(503).json({ message: 'Google is not answering right now. Please try again in a minute.' });
    }
    return response.status(401).json({ message: 'Google sign-in could not be verified. Please try again.' });
  }

  if (!claims?.sub || !claims.email || claims.email_verified !== true) {
    return response.status(401).json({ message: 'Use a Google account with a verified email address.' });
  }

  try {
    let isNew = false;
    let user = await User.findOne({ googleId: claims.sub });
    if (!user) {
      const email = claims.email.toLowerCase();
      user = await User.findOne({ email });
      if (user) {
        if (user.googleId && user.googleId !== claims.sub) {
          return response.status(409).json({ message: 'This email is already linked to a different Google account.' });
        }
        user.googleId = claims.sub;
        await user.save();
        // Sign-up never checked who owns the address, and Google just has. Drop the old password,
        // so whoever set it cannot keep using the account.
        await User.updateOne({ _id: user._id }, { $unset: { passwordHash: 1 } });
      } else {
        user = await User.create({
          name: claims.name?.trim() || email.split('@')[0] || 'Google user',
          email,
          googleId: claims.sub,
        });
        isNew = true;
      }
    }

    void logActivity(isNew ? 'signup' : 'login', isNew ? `${user.name} signed up with Google` : `${user.name} signed in with Google`, user._id, { who: user.name });
    return response.json({
      token: issueToken(user.id, 'google'),
      user: await toAccount(user, 'google'),
    });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      return response.status(409).json({ message: 'This Google account is already linked. Please sign in again.' });
    }
    void reportError('Google sign-in failed', error);
    return response.status(500).json({ message: 'Could not sign you in with Google. Please try again.' });
  }
});

/** What this server can offer. The hour is null when no reminder can be sent. */
router.get('/options', (_request, response) => response.json({ passwordReset: canSendMail(), reminderHourUtc: canRemind() ? REMINDER_HOUR_UTC : null }));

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
