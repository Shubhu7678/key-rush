import type { GuestRun } from './guestRuns';

export interface TypingDay {
  /** YYYY-MM-DD where the player lives. */
  date: string;
  runs: number;
  seconds: number;
  /** Played before typing time was kept, so the real time is not known. */
  partial?: boolean;
}

export const GOAL_MINUTES = [5, 10, 15, 20] as const;
export const DEFAULT_GOAL_MINUTES = 5;

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** The same rule as the server: below 5 WPM someone was mostly away, so only part of the time counts. */
export const countedSeconds = (run: { wpm: number; durationSeconds: number }) => Math.round(run.durationSeconds * Math.min(1, run.wpm / 5));

/** A guest's last seven days, today last. */
export function guestWeek(runs: GuestRun[], now = new Date()): TypingDay[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index));
    const played = runs.filter((run) => localDay(new Date(run.playedAt)) === date);
    return { date, runs: played.length, seconds: played.reduce((sum, run) => sum + countedSeconds(run), 0) };
  });
}

/** "45s", "6 min", "1h 5m". Whole minutes only, so it never says more than was typed. */
export function shortTime(seconds: number) {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

const left = (seconds: number) => (seconds < 60 ? `${Math.ceil(seconds)}s` : `${Math.ceil(seconds / 60)} min`);

/** True for the one run that took today's time past the goal. */
export function goalJustReached(before: TypingDay[] | undefined, after: TypingDay[] | undefined, goalMinutes: number) {
  const [then, now] = [before?.[before.length - 1], after?.[after.length - 1]];
  if (!then || !now || now.seconds < goalMinutes * 60) return false;
  // On a new day nothing had been typed yet.
  return then.date !== now.date || then.seconds < goalMinutes * 60;
}

export const GOAL_DONE = 'Today’s goal is done';

/** The one thing worth saying about today: the nearest target first, and only good news once both are passed. */
export function timeNote(week: TypingDay[], goalMinutes: number) {
  const today = week[week.length - 1];
  const before = week[week.length - 2];
  if (!today) return '';
  const goal = goalMinutes * 60;
  // Unknown or missed days are nothing to compare with.
  const yesterday = before && !before.partial ? before.seconds : 0;
  const toGoal = goal - today.seconds;
  const toYesterday = yesterday - today.seconds;
  if (toYesterday > 0 && (toGoal <= 0 || toYesterday < toGoal)) return `${left(toYesterday)} more to beat yesterday`;
  if (toGoal > 0) return `${left(toGoal)} more to reach today’s goal`;
  const ahead = today.seconds - yesterday;
  if (yesterday > 0 && ahead >= 60) return `You beat yesterday by ${shortTime(ahead)}`;
  return GOAL_DONE;
}
