import { isId } from './code.js';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { User } from '../models/User.js';
import { reportError } from './errors.js';
import { canSendMail, mailIsResting, reminderMailer } from './mail.js';
import { totalsFor, typingDays } from './totalsStore.js';
import { localDay, streaks } from './typingTime.js';

/** Must match the schedule in vercel.json. */
export const REMINDER_HOUR_UTC = 14;
/** Gmail allows about 500 emails a day, and sign-up codes need some of those. */
const MOST_PER_RUN = 300;
const AT_ONCE = 5;
/** Vercel ends a request that takes too long. Whoever is left out comes first the next day. */
const STOP_AFTER_MS = 45_000;

const sign = (userId: string) => createHmac('sha256', process.env.JWT_SECRET ?? '').update(`reminder-off:${userId}`).digest('base64url');
const same = (left: string, right: string) => left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right));

/** Offered only where it can really arrive: mail is set up, and so is the secret of the daily timer. */
export const canRemind = () => canSendMail() && Boolean(process.env.CRON_SECRET);

export const isTimer = (header: string | undefined) => Boolean(process.env.CRON_SECRET) && same(header ?? '', `Bearer ${process.env.CRON_SECRET}`);

const offToken = (userId: string) => `${userId}.${sign(userId)}`;

/** Whose reminder this link turns off, or null when it is not one of ours. */
export function readOffToken(token: unknown) {
  const [userId, signature] = typeof token === 'string' ? token.split('.') : [];
  return userId && signature && isId(userId) && same(signature, sign(userId)) ? userId : null;
}

/** One email to everyone who asked for it, has a streak and has not typed yet today. Safe to run twice: each player is claimed for the day. */
export async function sendReminders(now = new Date()) {
  const started = Date.now();
  const result = { sent: 0, failed: 0 };
  const waiting = await User.find({ streakReminder: true }).sort({ reminderDay: 1, _id: 1 }).select('name email timeZone reminderDay').lean();
  const mailer = reminderMailer();

  const remind = async (user: (typeof waiting)[number]) => {
    const today = localDay(now, user.timeZone ?? undefined);
    if (user.reminderDay === today) return;
    const days = await typingDays(user._id, await totalsFor(user._id));
    const streak = streaks(days, today).current;
    if (!streak || days.some((day) => day.date === today && day.runs > 0)) return;
    // Taken before sending, so two runs at once cannot both write to the same person.
    const claimed = await User.updateOne({ _id: user._id, streakReminder: true, reminderDay: { $ne: today } }, { $set: { reminderDay: today } });
    if (!claimed.modifiedCount) return;
    try {
      await mailer.send(user.email, streak, offToken(String(user._id)));
      result.sent += 1;
    } catch (error) {
      result.failed += 1;
      await reportError('Streak reminder failed', error);
      await User.updateOne({ _id: user._id, reminderDay: today }, user.reminderDay ? { $set: { reminderDay: user.reminderDay } } : { $unset: { reminderDay: 1 } });
    }
  };

  const queue = [...waiting];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    // With the email service down, the rest would only fail one by one.
    while (queue.length && !mailIsResting() && result.sent + result.failed < MOST_PER_RUN && Date.now() - started < STOP_AFTER_MS) {
      await remind(queue.shift()!).catch((error) => reportError('Streak reminder failed', error));
    }
  }));
  mailer.close();
  return result;
}
