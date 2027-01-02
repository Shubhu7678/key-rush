import { known, recent } from './answers';
import { FRESH_MS, keyOf, runOn, send } from './request';

export interface DailyChallenge {
  week?: Array<{ date: string; wpm: number | null }>;
  date: string;
  passage: string;
  endsInSeconds: number;
  players: number;
  streak: number;
  you: { rank: number; wpm: number; accuracy: number } | null;
  rows: Array<{ rank: number; name: string; username: string | null; country: string | null; wpm: number; accuracy: number; isYou: boolean }>;
}

/** Kept only while fresh, not shown old: a run being typed must not be disturbed by an answer that comes later. */
export const knownDaily = (token: string) => runOn(known<DailyChallenge>(keyOf('/daily', token || undefined), FRESH_MS));
export async function getDaily(token: string, signal?: AbortSignal) {
  const again = knownDaily(token);
  // Not fresh, or the day has just ended: then a new passage is waiting.
  return again ?? recent(keyOf('/daily', token || undefined), 0, () => send<DailyChallenge>('/daily', { signal }, token || undefined));
}
