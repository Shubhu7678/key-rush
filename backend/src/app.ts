import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';

import { byEmail, rateLimit } from './middleware/rateLimit.js';

import authRoutes from './routes/auth.js';
import raceRoutes from './routes/races.js';
import sessionRoutes from './routes/sessions.js';
import challengeRoutes from './routes/challenges.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import presenceRoutes from './routes/presence.js';
import dailyRoutes from './routes/daily.js';
import leagueRoutes from './routes/leagues.js';
import guestRoutes from './routes/guests.js';

export const app = express();

app.set('trust proxy', 1); // Vercel sits in front, so this gives the visitor's own IP

app.use(cors({ origin: '*' }));
// A batch of guest runs is bigger than any other request; this has to come before the general parser.
app.use('/api/sessions/import', express.json({ limit: '256kb' }));
app.use(express.json({ limit: '32kb' }));
app.use('/api/presence/leave', express.json({ type: 'text/plain', limit: '1kb' }));

// MongoDB connection
let connectionPromise: Promise<typeof mongoose> | null = null;

app.use('/api', async (_request, response, next) => {
  try {
    const mongoUri = process.env.MONGODB_URI;

    if (!mongoUri) {
      throw new Error('MONGODB_URI is missing');
    }

    if (mongoose.connection.readyState !== 1) {
      connectionPromise ??= mongoose.connect(mongoUri);
      await connectionPromise;
    }

    next();
  } catch (error) {
    connectionPromise = null;
    console.error('MongoDB connection failed:', error);

    response.status(503).json({
      message: 'Database connection failed'
    });
  }
});

app.get('/api/health', (_request, response) =>
  response.json({ status: 'ok' })
);

// Race progress and status are left out: they are called several times a second.
app.post('/api/auth/login', rateLimit('login', 10, 15), rateLimit('login-email', 20, 60, byEmail));
app.post('/api/auth/google', rateLimit('google', 20, 15));
app.patch('/api/auth/me', rateLimit('profile', 20, 10));
app.post('/api/sessions/import', rateLimit('import', 10, 60));
app.get('/api/public/*', rateLimit('public', 120, 5));
app.post('/api/races/join', rateLimit('race-join', 30, 5));
app.post('/api/auth/signup', rateLimit('signup', 5, 60));
app.post('/api/sessions', rateLimit('sessions', 120, 10));
app.post(['/api/challenges', '/api/challenges/:code/result'], rateLimit('challenges', 60, 10));
app.post('/api/guests/runs', rateLimit('guests', 60, 10));

app.use('/api/auth', authRoutes);
app.use('/api/races', raceRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/presence', presenceRoutes);
app.use('/api/daily', dailyRoutes);
app.use('/api/leagues', leagueRoutes);
app.use('/api/guests', guestRoutes);

app.use((request, response) =>
  response.status(404).json({
    message: `Route not found: ${request.path}`
  })
);

export default app;