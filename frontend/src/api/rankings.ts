import { known, recent } from './answers';
import { FRESH_MS, keyOf, remembered, runOn, send } from './request';

export interface RankPlace {
  rank: number;
  total: number;
  nextWpm: number | null;
}

export interface TestRanking {
  seconds: number;
  best: number | null;
  players: number;
  world: RankPlace | null;
  country: RankPlace | null;
}

export function getRankings(token: string, signal?: AbortSignal) {
  return remembered<{ country: string | null; tests: TestRanking[] }>('/sessions/rankings', token, signal);
}
export const knownRankings = (token: string) => known<{ tests: TestRanking[] }>(keyOf('/sessions/rankings', token))?.value.tests ?? null;

export interface LeaderboardRow {
  rank: number;
  name: string;
  username: string | null;
  country: string | null;
  wpm: number;
  accuracy: number;
  at: string;
  isYou: boolean;
}

export interface Board { total: number; rows: LeaderboardRow[]; me: LeaderboardRow | null }
/** `from` skips that many places, for the next page. */
export interface BoardQuery { seconds: number; country?: string | null; period: 'all' | 'week'; from?: number }
const boardPath = ({ seconds, country, period, from }: BoardQuery) => `/public/leaderboard?${new URLSearchParams({ seconds: String(seconds), period, ...(country ? { country } : {}), ...(from ? { from: String(from) } : {}) })}`;
export const getLeaderboard = (token: string, query: BoardQuery, signal?: AbortSignal) => remembered<Board>(boardPath(query), token || undefined, signal);
export const knownLeaderboard = (token: string, query: BoardQuery) => known<Board>(keyOf(boardPath(query), token || undefined))?.value ?? null;

export interface League {
  tier: number;
  tiers: string[];
  week: string;
  endsInSeconds: number;
  joined: boolean;
  promote: number;
  demote: number;
  last: { week: string; rank: number; size: number; from: number; to: number } | null;
  rows: Array<{ rank: number; name: string; username: string | null; country: string | null; xp: number; isYou: boolean }>;
}

export const knownLeague = (token: string) => runOn(known<League>(keyOf('/leagues', token)));
export async function getLeague(token: string, signal?: AbortSignal) {
  const again = runOn(known<League>(keyOf('/leagues', token), FRESH_MS));
  return again ?? recent(keyOf('/leagues', token), 0, () => send<League>('/leagues', { signal }, token));
}
