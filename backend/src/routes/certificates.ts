import type { NextFunction, Response } from 'express';
import { newCode } from '../lib/code.js';
import { authenticate, type AuthRequest } from '../middleware/authenticate.js';
import { Certificate } from '../models/Certificate.js';
import { PracticeSession } from '../models/PracticeSession.js';
import { User } from '../models/User.js';
import { Router } from '../lib/router.js';

const router = Router();
/** Shorter tests say too little about how someone types. */
const SHORTEST = 60;
const LEAST_ACCURACY = 90;

const route = (handler: (request: AuthRequest, response: Response) => Promise<unknown>) =>
  (request: AuthRequest, response: Response, next: NextFunction) => { handler(request, response).catch(next); };
type Row = { _id: string; name: string; lessonId: string; seconds: number; wpm: number; accuracy: number; playedAt: Date };
const view = ({ _id, name, lessonId, seconds, wpm, accuracy, playedAt }: Row) => ({ code: _id, name, lessonId, seconds, wpm, accuracy, playedAt });

router.get('/', authenticate, route(async (request, response) => {
  const rows = await Certificate.find({ userId: request.userId }).sort({ playedAt: -1 }).limit(20).lean<Row[]>();
  return response.json({ certificates: rows.map(view) });
}));

/** Made from a saved run, never from numbers in the request. Asking twice gives the same one. */
router.post('/', authenticate, route(async (request, response) => {
  const sessionId = typeof request.body?.sessionId === 'string' && /^[a-f0-9]{24}$/.test(request.body.sessionId) ? request.body.sessionId : null;
  const [run, owner] = await Promise.all([
    sessionId ? PracticeSession.findOne({ _id: sessionId, userId: request.userId }).lean() : null,
    User.findById(request.userId).select('name').lean(),
  ]);
  if (!run || !owner) return response.status(404).json({ message: 'That run is not saved in your account any more.' });
  const good = run.mode === 'exam' ? run.passed === true : run.mode === 'time' && !run.lessonId.startsWith('lesson-') && run.timeLimitSeconds >= SHORTEST && run.accuracy >= LEAST_ACCURACY;
  if (!good) return response.status(400).json({ message: 'Certificates are for passed exams, and for tests of a minute or more with at least 90% accuracy.' });
  const made = { _id: newCode(10), userId: run.userId, sessionId: run._id, name: owner.name, lessonId: run.lessonId, seconds: run.timeLimitSeconds, wpm: run.wpm, accuracy: run.accuracy, playedAt: run.createdAt };
  const row = await Certificate.findOneAndUpdate({ sessionId: run._id }, { $setOnInsert: made }, { returnDocument: 'after', upsert: true }).lean<Row>();
  return response.status(201).json({ certificate: view(row!) });
}));

/** Anyone with the link can check it. */
router.get('/:code', route(async (request, response) => {
  const row = await Certificate.findById(String(request.params.code).toLowerCase().slice(0, 20)).lean<Row>();
  if (!row) return response.status(404).json({ message: 'There is no certificate with this code.' });
  return response.json({ certificate: view(row) });
}));

export default router;
