import type { UserStats } from '../api';

/** The menu starts with what a new visitor can use, and gets the rest once they have a result to compare. */
const GROWN_KEY = 'keyrush-menu-grown';
const ALL_KEY = 'keyrush-menu-all';

export const readGrown = () => { const value = localStorage.getItem(GROWN_KEY); return value === null ? null : value === 'yes'; };
export const keepGrown = (grown: boolean) => localStorage.setItem(GROWN_KEY, grown ? 'yes' : 'no');
export const showsAll = () => localStorage.getItem(ALL_KEY) === 'on';
export const setShowsAll = (on: boolean) => localStorage.setItem(ALL_KEY, on ? 'on' : 'off');

/** `remembered` is what this browser saw last: it keeps the menu still while the account loads, and after signing out. */
export function hasGrown({ signedIn, stats, guestRuns, remembered }: { signedIn: boolean; stats: Pick<UserStats, 'gamesPlayed' | 'typingWeek'> | null; guestRuns: number; remembered: boolean | null }) {
  if (!signedIn) return guestRuns > 0 || remembered === true;
  if (stats) return stats.gamesPlayed > 0 || (stats.typingWeek ?? []).some((day) => day.runs > 0);
  // Nothing known yet: most people signing in on a new device have played before.
  return remembered ?? true;
}
