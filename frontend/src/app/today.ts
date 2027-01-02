import type { UserStats } from '../api';
import { dayText, utcDay } from '../lib/format';
import { guestStreak, type GuestRun } from '../lib/guestRuns';
import { DEFAULT_GOAL_MINUTES, guestWeek, shortTime } from '../lib/typingTime';
import { appLanguage, t } from '../lib/i18n';

/** Today's typing time and the last seven days: from the account, or from this browser for a guest. Null until the account's are known. */
export function readToday(signedIn: boolean, stats: UserStats | null, guestRuns: GuestRun[]) {
  if (signedIn && !stats?.typingWeek) return null;
  const days = signedIn ? stats!.typingWeek : guestWeek(guestRuns);
  const minutes = signedIn ? stats!.dailyMinutes : DEFAULT_GOAL_MINUTES;
  const { seconds } = days[days.length - 1];
  const typed = seconds < 60 && seconds > 0 ? shortTime(seconds) : Math.floor(seconds / 60);
  return {
    seconds,
    minutes,
    days,
    share: Math.min(1, seconds / (minutes * 60)),
    streak: signedIn ? stats!.currentStreak : guestStreak(guestRuns),
    label: seconds >= minutes * 60 ? t('{0} today', shortTime(seconds)) : t('{0} of {1} min', typed, minutes),
    week: days.map((day) => ({ letter: appLanguage === 'hindi' ? dayText(day.date, { weekday: 'narrow' }) : 'SMTWTFS'[utcDay(day.date).getUTCDay()], played: day.runs > 0 })),
  };
}
export type Today = NonNullable<ReturnType<typeof readToday>>;
