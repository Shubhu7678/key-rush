import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';

import { connectDatabase } from './lib/db.js';
import { reportError } from './lib/errors.js';
import { countCalls } from './lib/usage.js';
import { byEmail, byPerson, memoryLimit, rateLimit } from './middleware/rateLimit.js';

import authRoutes from './routes/auth.js';
import signupRoutes from './routes/signup.js';
import passwordResetRoutes from './routes/passwordReset.js';
import accountRoutes from './routes/account.js';
import raceRoutes from './routes/races.js';
import sessionRoutes from './routes/sessions.js';
import challengeRoutes from './routes/challenges.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import inviteRoutes from './routes/invites.js';
import presenceRoutes from './routes/presence.js';
import dailyRoutes from './routes/daily.js';
import leagueRoutes from './routes/leagues.js';
import guestRoutes from './routes/guests.js';
import reminderRoutes from './routes/reminders.js';
import roomRoutes from './routes/rooms.js';
import friendRoutes from './routes/friends.js';
import errorRoutes from './routes/errors.js';
import certificateRoutes from './routes/certificates.js';

export const app = express();

app.set('trust proxy', 1); // Vercel sits in front, so this gives the visitor's own IP
app.disable('x-powered-by');
app.use((_request, response, next) => {
  response.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Strict-Transport-Security': 'max-age=31536000',
  });
  next();
});

// A short secret can be guessed from any one token, and then anyone can sign in as anyone.
if ((process.env.JWT_SECRET?.length ?? 0) < 32) console.warn('SECURITY: JWT_SECRET is shorter than 32 characters. Replace it with a long random value.');

// Browsers hide this header from the page unless it is named here, and the app waits as long as it says.
app.use(cors({ origin: '*', exposedHeaders: ['Retry-After'] }));
app.use('/api', countCalls);
// Stops a flood from one address before its body is read or the database is touched. Room for a class of about 100.
// Races and rooms have their own ceilings below, because each racer calls them several times a second.
const flood = memoryLimit(3000, 1);
const isRace = (path: string) => /^\/(races|rooms)(\/|$)/i.test(path);
app.use('/api', (request, response, next) => (isRace(request.path) ? next() : flood(request, response, next)));
// A batch of guest runs is bigger than any other request; this has to come before the general parser.
app.use('/api/sessions/import', express.json({ limit: '256kb' }));
app.use(express.json({ limit: '32kb' }));
app.use('/api/presence/leave', express.json({ type: 'text/plain', limit: '1kb' }));

// MongoDB connection
app.use('/api', async (_request, response, next) => {
  try {
    const mongoUri = process.env.MONGODB_URI;

    if (!mongoUri) {
      throw new Error('MONGODB_URI is missing');
    }

    await connectDatabase(mongoUri);

    next();
  } catch (error) {
    console.error('MongoDB connection failed:', error);

    response.status(503).json({
      message: 'KeyRush is having trouble right now. Please try again in a moment.'
    });
  }
});

app.get('/api/health', (_request, response) =>
  response.json({ status: 'ok' })
);

// Every route has this overall ceiling: per account when signed in, per address for guests, who may share one.
// Races are capped separately: they are called several times a second by each racer.
// Kept in memory, so an ordinary request costs no extra database write.
const overall = memoryLimit(1500, 5, byPerson);
app.use('/api', (request, response, next) => (isRace(request.path) ? next() : overall(request, response, next)));
// The limit leaves room for a whole class racing from one address.
app.use('/api/races', memoryLimit(6000, 1));
app.use('/api/rooms', memoryLimit(1500, 1));
app.post(['/api/rooms', '/api/rooms/:code/join'], rateLimit('rooms', 100, 10, byPerson));

// Tighter limits where a request is costly or worth guessing at.
app.post('/api/auth/login', rateLimit('login', 10, 15), rateLimit('login-email', 20, 60, byEmail));
app.post('/api/auth/forgot', rateLimit('forgot', 10, 15), rateLimit('forgot-email', 3, 60, byEmail));
app.post('/api/auth/reset', rateLimit('reset', 10, 15));
app.post('/api/auth/google', rateLimit('google', 20, 15));
app.patch('/api/auth/me', rateLimit('profile', 40, 10, byPerson));
app.post('/api/sessions/import', rateLimit('import', 40, 60, byPerson));
app.get('/api/public/*', rateLimit('public', 120, 5, byPerson));
app.post('/api/races/join', rateLimit('race-join', 30, 5, byPerson));
app.post('/api/auth/signup', rateLimit('signup', 10, 60), rateLimit('signup-email', 5, 60, byEmail));
app.post('/api/auth/signup/verify', rateLimit('signup-verify', 30, 15));
app.post('/api/auth/signup/resend', rateLimit('signup-resend', 10, 60));
app.post('/api/sessions', rateLimit('sessions', 120, 10, byPerson));
app.post(['/api/challenges', '/api/challenges/:code/result'], rateLimit('challenges', 60, 10, byPerson));
app.post('/api/guests/runs', rateLimit('guests', 60, 10));

app.post('/api/presence', rateLimit('presence', 600, 5, byPerson));
app.get('/api/presence', rateLimit('presence-list', 300, 5, byPerson));
app.post('/api/invites', rateLimit('invites', 20, 5, byPerson));
app.use('/api/invites', memoryLimit(600, 5, byPerson));
app.get('/api/daily', rateLimit('daily', 300, 5, byPerson));
app.use('/api/reminders', memoryLimit(30, 5));
app.post('/api/friends', rateLimit('friends', 30, 10, byPerson));
app.post('/api/certificates', rateLimit('certificates', 30, 10, byPerson));
app.delete('/api/auth/me', rateLimit('delete', 10, 15, byPerson));

app.post('/api/errors', rateLimit('errors', 20, 10, byPerson));

app.use('/api/errors', errorRoutes);
app.use('/api/auth', authRoutes, signupRoutes, passwordResetRoutes, accountRoutes);
app.use('/api/races', raceRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/presence', presenceRoutes);
app.use('/api/invites', inviteRoutes);
app.use('/api/daily', dailyRoutes);
app.use('/api/leagues', leagueRoutes);
app.use('/api/guests', guestRoutes);
app.use('/api/reminders', reminderRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/certificates', certificateRoutes);

app.use((request, response) =>
  response.status(404).json({
    message: `Route not found: ${request.path}`
  })
);

// Anything a route did not expect ends here, instead of leaving the visitor waiting. Express needs all four parameters.
app.use(async (error: unknown, request: Request, response: Response, next: NextFunction) => {
  // Unreadable or oversized requests are the sender's mistake, not a problem to report.
  const status = (error as { status?: unknown })?.status;
  const theirs = typeof status === 'number' && status >= 400 && status < 500;
  // Before the answer, because Vercel may pause the server right after it.
  if (!theirs) await reportError(`${request.method} ${request.path}`.replace(/\/([a-f0-9-]{20,}|\d+)(?=\/|$)/g, '/:id'), error);
  if (response.headersSent) return next(error);
  return response.status(theirs ? status : 500).json({ message: theirs ? 'That request could not be read.' : 'Something went wrong on our side. Please try again.' });
});

export default app;
