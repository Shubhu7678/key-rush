import type { RaceState } from './races';
import { request } from './request';

/** Your place in a room. The key is what proves it is yours. */
export interface RoomSeat { id: string; key: string }
export interface RoomState {
  code: string;
  most: number;
  /** Who can start the race. */
  host: string | null;
  you: string | null;
  players: Array<{ id: string; name: string; racing: boolean }>;
  /** The race about to start, for those with a seat in it. */
  race: RaceState | null;
  underWay: boolean;
}

const roomPost = <T>(path: string, body: object, token?: string) => request<T>(`/rooms${path}`, { method: 'POST', body: JSON.stringify(body) }, token || undefined);
export const createRoom = (token: string, name: string) => roomPost<{ seat: RoomSeat; room: RoomState }>('', { name }, token);
export const joinRoom = (token: string, code: string, name: string) => roomPost<{ seat: RoomSeat; room: RoomState }>(`/${encodeURIComponent(code)}/join`, { name }, token);
export const lookAtRoom = (code: string, key: string) => roomPost<{ room: RoomState }>(`/${encodeURIComponent(code)}/look`, { key });
export const startRoom = (code: string, key: string) => roomPost<{ room: RoomState }>(`/${encodeURIComponent(code)}/start`, { key });
export const leaveRoom = (code: string, key: string) => roomPost<unknown>(`/${encodeURIComponent(code)}/leave`, { key });
