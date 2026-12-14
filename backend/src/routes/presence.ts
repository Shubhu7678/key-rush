import { Router } from 'express';
import mongoose from 'mongoose';
import { ONLINE_WINDOW_MS } from '../lib/activity.js';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { Presence } from '../models/Presence.js';

const router = Router();
const CLIENT_ID = /^[a-z0-9-]{16,64}$/;

/** Heartbeat from an open tab. Returns how many people are online right now. */
router.post('/', optionalAuth, async (request: AuthRequest, response) => {
  const clientId = typeof request.body?.clientId === 'string' ? request.body.clientId : '';
  if (!CLIENT_ID.test(clientId)) return response.status(400).json({ message: 'Invalid client id.' });
  const now = new Date();
  await Presence.updateOne(
    { _id: clientId },
    request.userId
      ? { $set: { lastSeen: now, userId: new mongoose.Types.ObjectId(request.userId) } }
      : { $set: { lastSeen: now }, $unset: { userId: 1 } },
    { upsert: true },
  );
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
