import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { isDuplicate } from '../lib/errors.js';
import { optionalAuth, type AuthRequest } from '../middleware/authenticate.js';
import { Challenge } from '../models/Challenge.js';
import { User } from '../models/User.js';
import { logActivity } from '../lib/activity.js';
import { Router } from '../lib/router.js';

const router = Router();
const createSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  source: z.enum(['race', 'test', 'challenge']),
  passage: z.string().min(10).max(2000),
  wpm: z.number().min(1).max(400),
  accuracy: z.number().min(0).max(100),
  timeline: z.array(z.tuple([z.number().min(0).max(3_600_000), z.number().int().min(0).max(2000)])).min(2).max(400),
});

function newCode() {
  // 8 characters from an alphabet without look-alikes (no 0/o, 1/l/i).
  const alphabet = '23456789abcdefghjkmnpqrstuvwxyz';
  return Array.from(randomBytes(8), (byte) => alphabet[byte % alphabet.length]).join('');
}

function publicView(challenge: InstanceType<typeof Challenge>, username: string | null) {
  return {
    code: challenge.code,
    name: challenge.name,
    username,
    country: challenge.country ?? null,
    source: challenge.source,
    passage: challenge.passage,
    wpm: challenge.wpm,
    accuracy: challenge.accuracy,
    durationMs: challenge.durationMs,
    timeline: challenge.timeline,
    plays: challenge.plays,
    beaten: challenge.beaten,
    createdAt: challenge.get('createdAt'),
  };
}

router.post('/', optionalAuth, async (request: AuthRequest, response) => {
  const parsed = createSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ message: 'This run can’t be turned into a challenge.' });
  const { timeline, passage } = parsed.data;
  // Keep the recording sane: time only moves forward and never past the end of the passage.
  const samples = timeline
    .filter(([, chars]) => chars <= passage.length)
    .sort((left, right) => left[0] - right[0]);
  const last = samples[samples.length - 1];
  if (!last || last[1] < passage.length || last[0] <= 0) return response.status(400).json({ message: 'The recording must reach the end of the text.' });

  const user = request.userId ? await User.findById(request.userId).select('name username country').lean() : null;
  const runKey = createHash('sha256').update(JSON.stringify([user ? String(user._id) : parsed.data.name ?? '', parsed.data.source, passage, parsed.data.wpm, parsed.data.accuracy, samples])).digest('hex');
  const before = await Challenge.findOne({ runKey });
  if (before) return response.json({ challenge: publicView(before, user?.username ?? null) });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const challenge = await Challenge.create({
        code: newCode(),
        runKey,
        userId: user?._id,
        name: user?.name ?? parsed.data.name ?? 'A KeyRush typist',
        country: user?.country,
        source: parsed.data.source,
        passage,
        wpm: Math.round(parsed.data.wpm),
        accuracy: Math.round(parsed.data.accuracy),
        durationMs: Math.round(last[0]),
        timeline: samples,
      });
      void logActivity('challenge', `${challenge.name} created a ${challenge.wpm} WPM challenge`, user?._id, { who: challenge.name });
      return response.status(201).json({ challenge: publicView(challenge, user?.username ?? null) });
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      // The same run sent twice at the same moment: the other one made it.
      const made = await Challenge.findOne({ runKey });
      if (made) return response.json({ challenge: publicView(made, user?.username ?? null) });
    }
  }
  return response.status(500).json({ message: 'Could not create the challenge. Please try again.' });
});

router.get('/:code', async (request, response) => {
  const challenge = await Challenge.findOne({ code: String(request.params.code).toLowerCase() });
  if (!challenge) return response.status(404).json({ message: 'This challenge link doesn’t exist.' });
  const owner = challenge.userId ? await User.findById(challenge.userId).select('username').lean() : null;
  return response.json({ challenge: publicView(challenge, owner?.username ?? null) });
});

router.post('/:code/result', async (request, response) => {
  const won = request.body?.won === true;
  const challenge = await Challenge.findOneAndUpdate(
    { code: String(request.params.code).toLowerCase() },
    { $inc: { plays: 1, beaten: won ? 1 : 0 } },
    { returnDocument: 'after' },
  ).select('plays beaten name');
  if (!challenge) return response.status(404).json({ message: 'Challenge not found.' });
  void logActivity('challenge', `Someone ${won ? 'beat' : 'lost to'} ${challenge.name}'s challenge`);
  return response.json({ plays: challenge.plays, beaten: challenge.beaten });
});

export default router;
