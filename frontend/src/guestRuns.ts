import { importSessions, reportGuestRun, type PracticeResult } from './api';
import { clientId } from './usePresence';

export type GuestRun = PracticeResult & { playedAt: string };

const KEY = 'keyrush-guest-runs';
const MAX_RUNS = 50;

export function getGuestRuns(): GuestRun[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** Keeps a guest's run in this browser until they make an account. Oldest runs drop off first. */
export function addGuestRun(run: PracticeResult, now = new Date()) {
  const runs = [...getGuestRuns(), { ...run, playedAt: now.toISOString() }].slice(-MAX_RUNS);
  try {
    localStorage.setItem(KEY, JSON.stringify(runs));
  } catch {
    // Storage full or blocked: losing a guest run is better than breaking the result screen.
  }
  // Same rule for the server: a failed report must not get in the player's way.
  try {
    void reportGuestRun(clientId(), run).catch(() => undefined);
  } catch {
    // No storage or no crypto for the browser id.
  }
}

/** The guest's record for one kind of run, or 0. */
export function guestBest(matches: (run: GuestRun) => boolean) {
  return getGuestRuns().filter(matches).reduce((best, run) => Math.max(best, run.wpm), 0);
}

let inFlight: Promise<number> | null = null;

/** Moves saved guest runs into the signed-in account. Safe to call twice: the second call joins the first. */
export function importGuestRuns(token: string) {
  const runs = getGuestRuns();
  if (!runs.length) return Promise.resolve(0);
  inFlight ??= importSessions(token, runs)
    .then(({ imported }) => {
      // Keep anything played while the upload was on its way.
      const left = getGuestRuns().filter((run) => !runs.some((sent) => sent.playedAt === run.playedAt));
      localStorage.setItem(KEY, JSON.stringify(left));
      return imported;
    })
    .catch(() => 0)
    .finally(() => { inFlight = null; });
  return inFlight;
}
