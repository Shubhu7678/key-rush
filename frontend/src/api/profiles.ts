import type { TestRanking } from './rankings';
import { remembered } from './request';
import type { ModeStats } from './sessions';

export interface PublicProfile {
  name: string;
  username: string;
  country: string | null;
  joinedAt: string;
  gamesPlayed: number;
  totalDurationSeconds: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
  totalXp: number;
  raceWins: number;
  /** Online races played; missing from servers older than this field. */
  races?: number;
  modeRecords: ModeStats[];
  hindiRecords?: ModeStats[];
  rankings: TestRanking[];
}

export function getPublicProfile(username: string, signal?: AbortSignal) {
  return remembered<{ profile: PublicProfile }>(`/public/users/${encodeURIComponent(username)}`, undefined, signal);
}
