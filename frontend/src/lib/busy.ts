import { useEffect, useSyncExternalStore } from 'react';

/** What this player is in the middle of. Others see it in the online list, and race invites wait until it is over. */
export type Busy = 'race' | 'test' | null;

const active = new Map<symbol, 'race' | 'test'>();
const listeners = new Set<() => void>();
const current = (): Busy => { const kinds = [...active.values()]; return kinds.includes('race') ? 'race' : kinds[0] ?? null; };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Call from anything that can be typed in, with null while nothing is running. */
export function useBusy(kind: Busy) {
  useEffect(() => {
    if (!kind) return;
    const id = Symbol(kind);
    active.set(id, kind);
    listeners.forEach((listener) => listener());
    return () => { active.delete(id); listeners.forEach((listener) => listener()); };
  }, [kind]);
}

export const useBusyNow = () => useSyncExternalStore(subscribe, current);
