import type { Busy } from '../lib/busy';
import { known } from './answers';
import { keyOf, remembered, request } from './request';

interface FriendPerson {
  id: string;
  name: string;
  username: string | null;
  country: string | null;
  isYou: boolean;
  online: boolean;
  away?: boolean;
  busy: Busy;
  best: Record<15 | 30 | 60, { wpm: number; accuracy: number } | null>;
}
interface FriendAsk { id: string; name: string; username: string | null }
export interface FriendsData { people: FriendPerson[]; incoming: FriendAsk[]; outgoing: FriendAsk[] }

/** Who is online changes all the time, so this is used again only within a few seconds. */
export const getFriends = (token: string, signal?: AbortSignal) => remembered<FriendsData>('/friends', token, signal, 5_000);
export const knownFriends = (token: string) => known<FriendsData>(keyOf('/friends', token))?.value ?? null;
export const getWaitingFriends = (token: string, signal?: AbortSignal) => request<{ waiting: number }>('/friends/waiting', { signal }, token);
export const addFriend = (token: string, username: string) => request<{ status: 'asked' | 'friends'; name: string }>('/friends', { method: 'POST', body: JSON.stringify({ username }) }, token);
export const answerFriend = (token: string, id: string, yes: boolean) => request<unknown>(`/friends/${id}/${yes ? 'accept' : 'decline'}`, { method: 'POST' }, token);
/** Also takes back a request that has not been answered. */
export const removeFriend = (token: string, id: string) => request<unknown>(`/friends/${id}`, { method: 'DELETE' }, token);
