import { importSessions, reportGuestRun, type PracticeResult } from '../api';
import { clientId } from '../hooks/usePresence';
import { newRunId } from './unsavedRuns';

export type GuestRun = PracticeResult & { playedAt: string; /** So a run handed in twice is saved once. Runs from before this have none. */ runId?: string };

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
  const runs = [...getGuestRuns(), { ...run, runId: newRunId(), playedAt: now.toISOString() }].slice(-MAX_RUNS);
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

/** A guest's usual speed over their last few runs, or 0, and how many races they have run. */
export function guestPace() {
  const runs = getGuestRuns();
  const recent = runs.slice(-5);
  return {
    wpm: recent.length ? Math.round(recent.reduce((sum, run) => sum + run.wpm, 0) / recent.length) : 0,
    races: runs.filter((run) => run.mode === 'race').length,
  };
}

/** The guest's record for one kind of run, or 0. */
export function guestBest(matches: (run: GuestRun) => boolean) {
  return getGuestRuns().filter(matches).reduce((best, run) => Math.max(best, run.wpm), 0);
}

/** The local day a run was played on. */
const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/** Days in a row with a run. Today not being played yet does not break it. */
export function guestStreak(runs: GuestRun[], now = new Date()) {
  const days = new Set(runs.map((run) => dayKey(new Date(run.playedAt))));
  const cursor = new Date(now);
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
  return streak;
}

export interface GuestSummary { tests: number; best: number; accuracy: number; streak: number; minutes: number; recent: number[] }

/** What a guest stands to keep by signing up, or null before their first run. */
export function guestSummary(runs = getGuestRuns(), now = new Date()): GuestSummary | null {
  if (!runs.length) return null;
  const total = (pick: (run: GuestRun) => number) => runs.reduce((sum, run) => sum + pick(run), 0);
  return {
    tests: runs.length,
    best: Math.round(Math.max(...runs.map((run) => run.wpm))),
    accuracy: Math.round(total((run) => run.accuracy) / runs.length),
    streak: guestStreak(runs, now),
    minutes: Math.max(1, Math.round(total((run) => run.durationSeconds) / 60)),
    recent: runs.slice(-7).map((run) => Math.round(run.wpm)),
  };
}

let inFlight: Promise<number> | null = null;

/** Moves saved guest runs into the signed-in account. Safe to call twice: the second call joins the first. */
export function importGuestRuns(token: string) {
  const runs = getGuestRuns();
  if (!runs.length) return Promise.resolve(0);
  inFlight ??= importSessions(token, runs)
    .then(({ imported, settled }) => {
      const waiting = (run: GuestRun) => Boolean(settled && run.runId && !settled.includes(run.runId));
      // Keep anything played while the upload was on its way, and any run the server could not save just now.
      const left = getGuestRuns().filter((run) => waiting(run) || !runs.some((sent) => sent.playedAt === run.playedAt));
      localStorage.setItem(KEY, JSON.stringify(left));
      return imported;
    })
    .catch(() => 0)
    .finally(() => { inFlight = null; });
  return inFlight;
}
