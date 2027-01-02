import type { RoomSeat } from '../../api';

const seatKey = (code: string) => `keyrush-room-${code}`;

/** Kept for this tab, so a reload does not take a second seat. `raced` is the last race this seat was sent to. */
export interface Seat extends RoomSeat { raced?: string }

export function readSeat(code: string): Seat | null {
  try { return JSON.parse(sessionStorage.getItem(seatKey(code)) ?? 'null'); } catch { return null; }
}

export function keepSeat(code: string, seat: Seat | null) {
  try {
    if (seat) sessionStorage.setItem(seatKey(code), JSON.stringify(seat));
    else sessionStorage.removeItem(seatKey(code));
  } catch { /* A reload will ask for a new seat. */ }
}
