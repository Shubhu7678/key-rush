import { isTimer, canRemind, readOffToken, sendReminders } from '../lib/reminders.js';
import { User } from '../models/User.js';
import { reportError } from '../lib/errors.js';
import { Router } from '../lib/router.js';

const router = Router();

/** Called once a day by Vercel, which sends the secret along. */
router.get('/run', async (request, response) => {
  if (!isTimer(request.headers.authorization)) return response.status(401).json({ message: 'Not allowed.' });
  if (!canRemind()) return response.status(503).json({ message: 'Mail is not set up.' });
  try {
    const result = await sendReminders();
    console.log(`Streak reminders: ${result.sent} sent, ${result.failed} failed.`);
    return response.json(result);
  } catch (error) {
    void reportError('Streak reminders failed', error);
    return response.status(500).json({ message: 'Could not send the reminders.' });
  }
});

/** The "turn it off" link in the email. It works without signing in. */
router.post('/off', async (request, response, next) => {
  try {
    const userId = readOffToken(request.body?.token);
    if (!userId) return response.status(400).json({ message: 'This link is not complete. Open it from the email again.' });
    await User.updateOne({ _id: userId }, { $set: { streakReminder: false } });
    return response.json({ off: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
