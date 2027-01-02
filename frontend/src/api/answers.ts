/**
 * Recent answers from the server, kept in memory so moving between pages does not ask for the same thing again.
 * Saving, changing or signing in forgets them all, so nobody sees their own results as they were before.
 */
interface Answer { value: unknown; at: number }
const kept = new Map<string, Answer>();
let turn = 0;

/** Old answers still fill the page at once while a new one is on its way, but not older ones than this. */
const SHOWN_MS = 5 * 60_000;

/** The kept answer if it is at most `freshMs` old, otherwise a new one. */
export function recent<T>(key: string, freshMs: number, ask: () => Promise<T>): Promise<T> {
  const known = kept.get(key);
  if (known && Date.now() - known.at < freshMs) return Promise.resolve(known.value as T);
  const mine = turn;
  return ask().then((value) => {
    // Something was saved while this was on its way, so it may already be out of date.
    if (mine === turn) kept.set(key, { value, at: Date.now() });
    return value;
  });
}

/** What is known already, to draw a page at once instead of a loading picture. */
export function known<T>(key: string, maxAgeMs = SHOWN_MS): { value: T; ageMs: number } | null {
  const answer = kept.get(key);
  const ageMs = answer ? Date.now() - answer.at : Infinity;
  return answer && ageMs < maxAgeMs ? { value: answer.value as T, ageMs } : null;
}

export function forgetAnswers() {
  turn += 1;
  kept.clear();
}

/** Sent by the app all the time, and changing nothing that is kept here. */
const HARMLESS = /^\/(presence|races|rooms|invites|errors|guests)(\/|$)/;
export const changesAnswers = (method: string, path: string) => method !== 'GET' && !HARMLESS.test(path);
