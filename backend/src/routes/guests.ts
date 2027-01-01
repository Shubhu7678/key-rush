import { z } from 'zod';
import { logActivity } from '../lib/activity.js';
import { GuestSession } from '../models/GuestSession.js';
import { describeVisitor } from '../lib/visitor.js';
import { Router } from '../lib/router.js';

const router = Router();
/** No real run is shorter than this, so anything faster from one browser is a repeat or a script. */
const MIN_GAP_MS = 3000;

const guestRunSchema = z.object({
  clientId: z.string().regex(/^[a-z0-9-]{16,64}$/),
  lessonId: z.string().min(1).max(60),
  mode: z.enum(['lesson', 'time', 'words', 'quote', 'race', 'daily', 'exam', 'own']).default('lesson'),
  timeLimitSeconds: z.number().int().min(0).max(900).default(0),
  wordCount: z.number().int().min(0).max(500).default(0),
  wpm: z.number().min(0).max(500),
  accuracy: z.number().min(0).max(100),
  durationSeconds: z.number().int().min(0).max(3600),
});

router.post('/runs', async (request, response) => {
  const parsed = guestRunSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'Game result is invalid.' });
  const run = parsed.data;
  if (await GuestSession.exists({ clientId: run.clientId, createdAt: { $gte: new Date(Date.now() - MIN_GAP_MS) } })) {
    return response.status(429).json({ message: 'Too many games at once.' });
  }
  await GuestSession.create({ ...run, ...describeVisitor(request, request.body?.country) });
  const what = run.lessonId.startsWith('lesson-') ? 'finished a lesson'
    : run.mode === 'race' ? 'finished a race'
    : run.mode === 'time' ? `finished a ${run.timeLimitSeconds}s test` : run.mode === 'words' ? `finished a ${run.wordCount}-word test`
      : run.mode === 'quote' ? 'finished a quote test' : run.mode === 'daily' ? 'finished the daily challenge' : run.mode === 'exam' ? 'finished an exam practice' : run.mode === 'own' ? 'typed their own text' : 'finished a lesson';
  void logActivity('run', `Guest ${run.clientId.slice(0, 4)} ${what} at ${Math.round(run.wpm)} WPM`, null, { who: `Guest ${run.clientId.slice(0, 4)}`, wpm: run.wpm });
  return response.status(204).end();
});

export default router;
