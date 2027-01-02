import { request } from './request';

export interface Challenge {
  code: string;
  name: string;
  username: string | null;
  country: string | null;
  source: 'race' | 'test' | 'challenge';
  passage: string;
  wpm: number;
  accuracy: number;
  durationMs: number;
  timeline: Array<[number, number]>;
  plays: number;
  beaten: number;
  createdAt: string;
}

export function createChallenge(token: string, run: { name?: string; source: Challenge['source']; passage: string; wpm: number; accuracy: number; timeline: Array<[number, number]> }) {
  return request<{ challenge: Challenge }>('/challenges', { method: 'POST', body: JSON.stringify(run) }, token || undefined);
}

export function getChallenge(code: string, signal?: AbortSignal) {
  return request<{ challenge: Challenge }>(`/challenges/${encodeURIComponent(code)}`, { signal });
}

export function reportChallengeResult(code: string, won: boolean) {
  return request<{ plays: number; beaten: number }>(`/challenges/${encodeURIComponent(code)}/result`, { method: 'POST', body: JSON.stringify({ won }) });
}
