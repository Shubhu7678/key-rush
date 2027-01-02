import type { Busy } from '../lib/busy';
import type { JoinedRace, RaceState } from './races';
import { request } from './request';

export interface IncomingInvite { id: string; name: string; wpm: number; /** You two just raced. */ rematch?: boolean; /** How long it stays open. */ leftMs?: number }
export interface SentInvite {
  id: string;
  name: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';
  /** What the other person is doing while the invite waits. */
  busy: Busy | 'away';
  /** How long the invite stays open. */
  leftMs?: number;
  playerId?: string;
  race?: RaceState;
}

/** Asks someone to race: a person from the online list, or a rival from the race just finished. They may have asked first, and then the race is on at once. */
export function sendInvite(token: string, to: { to: string } | { raceId: string; racerId: string }) {
  return request<{ invite?: SentInvite; joined?: JoinedRace }>('/invites', { method: 'POST', body: JSON.stringify(to) }, token);
}

export function getIncomingInvite(token: string, signal?: AbortSignal) {
  return request<{ invite: IncomingInvite | null }>('/invites/incoming', { signal }, token);
}

export function getSentInvite(token: string, id: string, signal?: AbortSignal) {
  return request<{ invite: SentInvite }>(`/invites/${id}`, { signal }, token);
}

export function cancelInvite(token: string, id: string) {
  return request<{ invite: SentInvite }>(`/invites/${id}/cancel`, { method: 'POST' }, token);
}

export function acceptInvite(token: string, id: string) {
  return request<{ joined: JoinedRace }>(`/invites/${id}/accept`, { method: 'POST' }, token);
}

export function declineInvite(token: string, id: string) {
  return request<void>(`/invites/${id}/decline`, { method: 'POST' }, token);
}
