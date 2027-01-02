import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { toAccount } from '../lib/account.js';
import { logActivity } from '../lib/activity.js';
import { isDuplicate, reportError } from '../lib/errors.js';
import { canSendMail } from '../lib/mail.js';
import { canRemind, REMINDER_HOUR_UTC } from '../lib/reminders.js';
import { Router } from '../lib/router.js';
import { Resting, steady } from '../lib/steady.js';
import { issueToken } from '../lib/token.js';
import { User } from '../models/User.js';

const router = Router();
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72),
});
const googleSchema = z.object({
  credential: z.string().min(1).max(8192),
});

const googleClient = new OAuth2Client();
const google = steady('Google sign-in');
/** Google's keys could not be fetched. That says nothing about the person signing in. */
const googleIsDown = (error: unknown) => error instanceof Resting || (error instanceof Error && error.message.startsWith('Failed to retrieve verification certificates'));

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
    if (isDuplicate(error)) {
      return response.status(409).json({ message: 'This Google account is already linked. Please sign in again.' });
    }
    void reportError('Google sign-in failed', error);
    return response.status(500).json({ message: 'Could not sign you in with Google. Please try again.' });
  }
});

/** What this server can offer. The hour is null when no reminder can be sent. */
router.get('/options', (_request, response) => response.json({ passwordReset: canSendMail(), reminderHourUtc: canRemind() ? REMINDER_HOUR_UTC : null }));

export default router;
