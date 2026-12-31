import { useEffect, useRef } from 'react';
import { importSessions, RequestError, saveSession, type PracticeResult } from './api';
import { accountOf } from './login';

/** A run on its way to the account. It is written down before it is sent and crossed out once it has arrived. */
interface KeptRun { id: string; owner: string; run: PracticeResult; playedAt: string; failed?: boolean }

const KEY = 'keyrush-unsaved-runs';
const MOST = 200;
/** As many as fit in one request. */
const AT_ONCE = 20;
/** A run that was never reported as failed belongs to a tab that was closed, once it is this old. */
const ABANDONED_MS = 60_000;
const WAITS = [15_000, 30_000, 60_000, 2 * 60_000, 5 * 60_000, 10 * 60_000];

export const KEPT = 'Saved on this device. It will be added to your account by itself.';
export const KEPT_ADDED = 'Added to your account.';
export const NOT_KEPT = 'This result could not be saved.';

/** The account did not get the run. `kept` says it is safe on this device and will be sent again. */
export class NotSaved extends Error {
  constructor(readonly kept: boolean) { super(kept ? KEPT : NOT_KEPT); }
}
export const notSavedNote = (reason: unknown) => (reason instanceof NotSaved ? reason.message : NOT_KEPT);

function read(): KeptRun[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function write(runs: KeptRun[]) {
  try {
    if (runs.length) localStorage.setItem(KEY, JSON.stringify(runs.slice(-MOST)));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

const listeners = new Set<(failed: boolean) => void>();
const tell = (failed: boolean) => listeners.forEach((listener) => listener(failed));
export const newRunId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');

const remove = (ids: string[]) => write(read().filter((item) => !ids.includes(item.id)));

/** The server looked at the run and will never take it. Anything else is worth another try. */
const isRejected = (reason: unknown) => reason instanceof RequestError && (reason.status === 400 || reason.status === 413);

/** Saves a run to the account. If that fails it stays on this device and `useKeptRuns` sends it later. */
export async function saveRun(token: string, run: PracticeResult) {
  const id = newRunId();
  const owner = accountOf(token);
  const kept = owner !== null && write([...read(), { id, owner, run, playedAt: new Date().toISOString() }]);
  try {
    const answer = await saveSession(token, run, id);
    remove([id]);
    tell(false);
    return answer;
  } catch (reason) {
    if (isRejected(reason)) {
      remove([id]);
      throw new NotSaved(false);
    }
    write(read().map((item) => (item.id === id ? { ...item, failed: true } : item)));
    tell(true);
    throw new NotSaved(kept);
  }
}

const mine = (token: string) => {
  const owner = accountOf(token);
  return read().filter((item) => item.owner === owner);
};

let sending: Promise<number> | null = null;

/** Sends what this account still has on the device. Returns how many runs were added; the server skips any it already has. */
export function sendKeptRuns(token: string, now = Date.now()) {
  sending ??= (async () => {
    const ready = mine(token).filter((item) => item.failed || now - Date.parse(item.playedAt) > ABANDONED_MS);
    let added = 0;
    for (let start = 0; start < ready.length; start += AT_ONCE) {
      const batch = ready.slice(start, start + AT_ONCE);
      const { imported, settled } = await importSessions(token, batch.map(({ id, run, playedAt }) => ({ ...run, runId: id, playedAt })), true);
      // Another request may be busy with one of them; that one is asked about again.
      remove(settled ?? batch.map((item) => item.id));
      added += imported;
    }
    return added;
  })().finally(() => { sending = null; });
  return sending;
}

/** Keeps trying in the background while something is waiting: on opening, when the connection is back, and now and again. */
export function useKeptRuns(token: string, onAdded: () => void) {
  const latest = useRef(onAdded);
  latest.current = onAdded;
  useEffect(() => {
    if (!token) return;
    let timer = 0;
    let tries = 0;
    let stopped = false;
    const later = () => {
      window.clearTimeout(timer);
      if (!stopped && mine(token).length) timer = window.setTimeout(send, WAITS[Math.min(tries++, WAITS.length - 1)]);
    };
    async function send() {
      window.clearTimeout(timer);
      if (stopped || !mine(token).length) return;
      const added = await sendKeptRuns(token).catch(() => 0);
      if (added && !stopped) latest.current();
      later();
    }
    const again = () => { tries = 0; void send(); };
    const visible = () => { if (document.visibilityState === 'visible') void send(); };
    // A run that did arrive means the connection is back.
    const heard = (failed: boolean) => { if (failed) { tries = 0; later(); } else again(); };
    void send();
    listeners.add(heard);
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', visible);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      listeners.delete(heard);
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [token]);
}
