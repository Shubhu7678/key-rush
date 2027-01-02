import type { Busy } from '../lib/busy';
import { detectCountry } from '../lib/countries';
import { API_BASE, request, timeZone } from './request';

export function sendPresence(token: string, clientId: string, busy: Busy, hidden = false) {
  return request<{ online: number }>('/presence', { method: 'POST', body: JSON.stringify({ clientId, path: window.location.pathname, country: detectCountry(), busy, hidden, timeZone: timeZone() }) }, token || undefined);
}

export interface OnlinePeople {
  signedIn: number;
  guests: number;
  /** Signed in, but they asked not to be listed. */
  hidden?: number;
  /** Signed-in people, you last. At most 50, so it can be shorter than signedIn. */
  people: OnlinePerson[];
}

export interface OnlinePerson {
  id: string;
  name: string;
  username: string | null;
  country: string | null;
  bestWpm: number | null;
  busy: Busy;
  /** Typed today, where they live. Null when it is not known. */
  todaySeconds?: number | null;
  /** Their tab is open but not on screen. */
  away?: boolean;
  isYou: boolean;
}

export function getOnlinePeople(token: string, signal?: AbortSignal) {
  return request<OnlinePeople>('/presence', { signal }, token || undefined);
}

/** Fire-and-forget, so it still goes out while the tab is closing. */
export function leavePresence(clientId: string) {
  navigator.sendBeacon?.(`${API_BASE}/presence/leave`, JSON.stringify({ clientId }));
}
