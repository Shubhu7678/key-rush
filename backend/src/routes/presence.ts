import { Router } from 'express';
import mongoose from 'mongoose';
import { ONLINE_WINDOW_MS } from '../lib/activity.js';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { Presence } from '../models/Presence.js';
import { describeVisitor, isAutomated } from '../lib/visitor.js';

const router = Router();
const CLIENT_ID = /^[a-z0-9-]{16,64}$/;

/** Heartbeat from an open tab. Returns how many people are online right now. */
router.post('/', optionalAuth, async (request: AuthRequest, response) => {
  const clientId = typeof request.body?.clientId === 'string' ? request.body.clientId : '';
  if (!CLIENT_ID.test(clientId)) return response.status(400).json({ message: 'Invalid client id.' });
  const now = new Date();
  const path = typeof request.body?.path === 'string' && request.body.path.startsWith('/') ? request.body.path.slice(0, 80) : '';
  const about = { lastSeen: now, path, ...describeVisitor(request, request.body?.country) };
  if (!isAutomated(request)) {
    await Presence.updateOne(
      { _id: clientId },
      request.userId
        ? { $set: { ...about, userId: new mongoose.Types.ObjectId(request.userId) }, $setOnInsert: { firstSeen: now } }
        : { $set: about, $unset: { userId: 1 }, $setOnInsert: { firstSeen: now } },
      { upsert: true },
    );
  }
  const online = await Presence.countDocuments({ lastSeen: { $gte: new Date(now.getTime() - ONLINE_WINDOW_MS) } });
  return response.json({ online });
});

/** Called when a tab closes so it stops counting straight away. */
router.post('/leave', async (request, response) => {
  const clientId = typeof request.body?.clientId === 'string' ? request.body.clientId : '';
  if (CLIENT_ID.test(clientId)) await Presence.deleteOne({ _id: clientId });
  return response.status(204).end();
});

export default router;
