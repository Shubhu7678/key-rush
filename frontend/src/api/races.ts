import { request } from './request';

export interface RaceRacer {
  id: string;
  name: string;
  isBot: boolean;
  progress: number;
  mistakes: number;
  wpm: number;
  finishedAt: number | null;
  /** Signed in, so they can be asked for a rematch. */
  hasAccount?: boolean;
}

export interface RaceState {
  id: string;
  sentence: string;
  status: 'waiting' | 'countdown' | 'racing' | 'finished';
  startedAt: number | null;
  countdownSeconds: number;
  elapsedSeconds: number;
  racers: RaceRacer[];
}

/** `wpm` is the player's usual speed (0 if unknown) and `races` how many they have run: bots are chosen to match. */
export async function joinRace(name: string, pace: { wpm: number; races: number }, token = '') {
  return request<{ playerId: string; race: RaceState }>('/races/join', { method: 'POST', body: JSON.stringify({ name, ...pace }) }, token || undefined);
}

export async function getRace(raceId: string, signal?: AbortSignal) {
  return request<{ race: RaceState }>(`/races/${raceId}`, { signal });
}

export async function updateRaceProgress(raceId: string, playerId: string, typedText: string) {
  return request<{ race: RaceState }>(`/races/${raceId}/progress`, { method: 'POST', body: JSON.stringify({ playerId, typedText }) });
}

/** A seat in a race that has already been set up. */
export interface JoinedRace { playerId: string; race: RaceState }
