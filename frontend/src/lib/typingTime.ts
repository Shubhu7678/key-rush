import type { GuestRun } from './guestRuns';
import { t } from './i18n';

export interface TypingDay {
  /** YYYY-MM-DD where the player lives. */
  date: string;
  runs: number;
  seconds: number;
  /** Played before typing time was kept, so the real time is not known. */
  partial?: boolean;
}

/** The day with the most time typed. */
export interface BestDay { date: string; seconds: number }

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
  if (seconds < 60) return t('{0}s', Math.round(seconds));
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? t('{0} min', minutes) : t('{0}h {1}m', Math.floor(minutes / 60), minutes % 60);
}

/** "20:45", to the second, for comparing two days that are close together. */
export function clock(seconds: number) {
  const whole = Math.floor(seconds);
  const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, String(whole % 60).padStart(2, '0')];
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

const left = (seconds: number) => {
  const minutes = Math.ceil(seconds / 60);
  return seconds < 60 ? t('{0}s', Math.ceil(seconds)) : minutes < 60 ? t('{0} min', minutes) : t('{0}h {1}m', Math.floor(minutes / 60), minutes % 60);
};

/**
 * Where today stands: first the daily goal, then the player's best day so far, then a new record.
 * With what is left in words, and the shortest test that gets there. When none does: a minute to begin with, two once under way.
 */
export function goalNow(seconds: number, goalMinutes: number, best?: BestDay | null) {
  const goal = goalMinutes * 60;
  const stage: 'goal' | 'done' | 'record' | 'best' = seconds < goal ? 'goal' : !best ? 'done' : seconds <= best.seconds ? 'record' : 'best';
  // Level with the record does not beat it.
  const target = stage === 'record' ? best!.seconds + 1 : goal;
  const missing = Math.max(0, target - seconds);
  const fits = ([15, 30, 60, 120] as const).find((length) => length >= missing);
  return {
    stage,
    share: Math.min(1, seconds / target),
    left: left(missing),
    test: missing ? fits ?? (seconds ? 120 as const : 60 as const) : 60 as const,
    finishes: missing > 0 && fits !== undefined,
  };
}

/** True for the one run that took today's time past the goal. */
export function goalJustReached(before: TypingDay[] | undefined, after: TypingDay[] | undefined, goalMinutes: number) {
  const [then, now] = [before?.[before.length - 1], after?.[after.length - 1]];
  if (!then || !now || now.seconds < goalMinutes * 60) return false;
  // On a new day nothing had been typed yet.
  return then.date !== now.date || then.seconds < goalMinutes * 60;
}

export const GOAL_DONE = t('Today’s goal is done');

/** The one thing worth saying about today: the nearest target first, and only good news once both are passed. */
export function timeNote(week: TypingDay[], goalMinutes: number, best?: BestDay | null) {
  const today = week[week.length - 1];
  const before = week[week.length - 2];
  if (!today) return '';
  const goal = goalMinutes * 60;
  // Unknown or missed days are nothing to compare with.
  const yesterday = before && !before.partial ? before.seconds : 0;
  const toGoal = goal - today.seconds;
  const toYesterday = yesterday - today.seconds;
  if (toYesterday > 0 && (toGoal <= 0 || toYesterday < toGoal)) return t('{0} more to beat yesterday', left(toYesterday));
  if (toGoal > 0) return t('{0} more to reach today’s goal', left(toGoal));
  if (best && today.seconds <= best.seconds) return t('{0} more to beat your best day', left(best.seconds + 1 - today.seconds));
  if (best) return t('This is your best day yet');
  const ahead = today.seconds - yesterday;
  if (yesterday > 0 && ahead >= 60) return t('You beat yesterday by {0}', shortTime(ahead));
  return GOAL_DONE;
}
