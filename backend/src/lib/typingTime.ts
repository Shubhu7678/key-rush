import { COUNTED, type Run, type TotalsData, type TypingDay } from './totals.js';

export const GOAL_MINUTES = [5, 10, 15, 20] as const;
export const DEFAULT_GOAL_MINUTES = 5;
const WEEK = 7;

/** The calendar day it was for the player, or the UTC day if their time zone is missing or unknown. */
export function localDay(date: Date, timeZone?: string) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    const part = (type: string) => parts.find((item) => item.type === type)!.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function shiftDay(day: string, by: number) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}

/** Below this speed someone has mostly been away from the keyboard, so only part of the time counts. */
const SLOWEST_WPM = 5;
export const countedSeconds = (run: { wpm: number; durationSeconds: number }) => Math.round(run.durationSeconds * Math.min(1, run.wpm / SLOWEST_WPM));

/**
 * Typing days for totals made before typing time was kept. Every day played is known, but its time only
 * as far as the runs are still saved, so a day with runs missing is marked partial.
 */
export function startTypingDays(totals: TotalsData, saved: Run[]): TypingDay[] {
  const counted = new Set(totals.counted);
  // Only the newest ids are remembered. Once that list is full, anything older than it was counted too.
  const listed = saved.filter((run) => counted.has(String(run._id))).map((run) => run.createdAt.getTime());
  const oldest = counted.size >= COUNTED && listed.length ? Math.min(...listed) : 0;
  const known = saved.filter((run) => counted.has(String(run._id)) || run.createdAt.getTime() < oldest);
  return totals.days.filter((day) => day.runs > 0).map((day) => {
    const runs = known.filter((run) => run.createdAt.toISOString().slice(0, 10) === day.date);
    const seconds = runs.reduce((sum, run) => sum + countedSeconds(run), 0);
    return { date: day.date, runs: day.runs, seconds, ...(runs.length < day.runs ? { partial: true } : {}) };
  });
}

/** The fastest timed test of each of the player's own days. `days` in the totals are UTC ones, so the moment itself decides. */
export function bestByDay(totals: TotalsData, days: TypingDay[], timeZone?: string) {
  const played = new Set(days.map((day) => day.date));
  const bests = new Map<string, number>();
  for (const day of totals.days) {
    for (const { wpm, at } of Object.values(day.best ?? {})) {
      const own = localDay(new Date(at), timeZone);
      const date = played.has(own) ? own : day.date;
      bests.set(date, Math.max(bests.get(date) ?? 0, wpm));
    }
  }
  return bests;
}

/** The last seven days, oldest first, ending today. */
export function typingWeek(days: TypingDay[], today: string) {
  return Array.from({ length: WEEK }, (_, index) => {
    const date = shiftDay(today, index - WEEK + 1);
    const day = days.find((item) => item.date === date);
    return { date, runs: day?.runs ?? 0, seconds: day?.seconds ?? 0, partial: Boolean(day?.partial) };
  });
}

/** The day with the most time typed before today. For a day whose early runs were not timed, this is what is known. */
export function bestDayBefore(days: TypingDay[], today: string) {
  const best = days.reduce<TypingDay | null>((top, day) => (day.date < today && day.seconds > (top?.seconds ?? 0) ? day : top), null);
  return best && { date: best.date, seconds: best.seconds };
}

/** Days in a row with a run. Today not being played yet does not break it. */
export function streaks(days: TypingDay[], today: string) {
  const played = new Set(days.filter((day) => day.runs > 0).map((day) => day.date));
  let current = 0;
  for (let day = played.has(today) ? today : shiftDay(today, -1); played.has(day); day = shiftDay(day, -1)) current += 1;
  let longest = 0;
  let running = 0;
  for (const day of [...played].sort()) {
    running = played.has(shiftDay(day, -1)) ? running + 1 : 1;
    longest = Math.max(longest, running);
  }
  return { current, longest };
}
