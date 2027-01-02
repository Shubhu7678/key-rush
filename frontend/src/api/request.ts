import { canRepeat, createSteady, isOutage, nextTry } from '../lib/steady';
import { changesAnswers, forgetAnswers, recent } from './answers';
import { createFlights, isStopped } from './flights';
import { newestLogin } from './login';
import { mustWait, noteRefusal } from './slowDown';
import { serverText } from '../lib/i18n';

/** So the server knows which day it is for the player. */
export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const API_BASE = import.meta.env.VITE_API_URL ?? (import.meta.env.PROD
  ? 'https://key-rush-d6t3.vercel.app/api'
  : 'http://localhost:4000/api');

/** An answer from the server that says no. When the server cannot be reached at all, fetch throws its own error instead. */
export class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(serverText(message)); this.name = 'RequestError'; }
}

export async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  if (!changesAnswers(options.method ?? 'GET', path)) return send<T>(path, options, token);
  // Before and after: something asked for while this is being saved may still get the old answer.
  forgetAnswers();
  return send<T>(path, options, token).finally(forgetAnswers);
}

/** How long an answer is used again without asking. The server itself keeps the shared tables for 15 seconds. */
export const FRESH_MS = 30_000;
export const keyOf = (path: string, token?: string) => `${token ?? ''} ${path}`;
export const remembered = <T>(path: string, token?: string, signal?: AbortSignal, freshMs = FRESH_MS) => recent(keyOf(path, token), freshMs, () => send<T>(path, { signal }, token));

/** A clock that was counting down when the answer came has run on since. Null once it has run out. */
export function runOn<T extends { endsInSeconds: number }>(answer: { value: T; ageMs: number } | null) {
  if (!answer) return null;
  const endsInSeconds = answer.value.endsInSeconds - Math.round(answer.ageMs / 1000);
  return endsInSeconds > 0 ? { ...answer.value, endsInSeconds } : null;
}

/** Knows whether the server can be reached. Pages use it to load again once it can. */
export const server = createSteady(() => fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout?.(10_000) }).then((answer) => answer.ok));
if (typeof window !== 'undefined') window.addEventListener('online', server.tryNow);

const flights = createFlights();
const isRead = (key: string) => key.startsWith('GET ');

/** After signing out nothing that was asked for that account is needed any more. */
export const stopReads = (token: string) => flights.cancel((key) => key.startsWith(`GET ${token} `));

/** The same request twice at the same moment, such as a double click, is sent once and both get its answer. */
export function send<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const { signal, ...rest } = options;
  const method = options.method ?? 'GET';
  const key = [method, token ?? '', path, typeof options.body === 'string' ? options.body : ''].join(' ');
  // Only questions are stopped when nobody waits for them. Something being saved always goes through.
  if (method === 'GET') return flights.join(key, (stop) => patiently<T>(method, path, { ...rest, signal: stop }, token), signal);
  // An answer asked for before something was changed must not be handed to anyone who asks after it.
  flights.forget(isRead);
  return flights.join(key, () => patiently<T>(method, path, options, token)).finally(() => flights.forget(isRead));
}

/** Tries again after a short failure, when sending it twice does no harm. */
async function patiently<T>(method: string, path: string, options: RequestInit, token?: string): Promise<T> {
  const startedAt = Date.now();
  for (let tries = 1; ; tries += 1) {
    try {
      return await attempt<T>(method, path, options, token);
    } catch (reason) {
      if (isStopped(reason)) throw reason;
      const status = reason instanceof RequestError ? reason.status : null;
      const passing = status === null || [502, 503, 504].includes(status);
      const wait = passing && canRepeat(method, path) && navigator.onLine !== false ? nextTry(tries, Date.now() - startedAt) : null;
      if (wait === null) throw reason;
      await new Promise((done) => setTimeout(done, wait));
      options.signal?.throwIfAborted();
      if (server.holdBack(method, path)) throw reason;
    }
  }
}

const READ_MS = 20_000;

async function attempt<T>(method: string, path: string, options: RequestInit, token?: string): Promise<T> {
  const wait = mustWait(method, path);
  if (wait !== null) throw new RequestError(wait, 429);
  // The words browsers use themselves, which pages already explain.
  if (server.holdBack(method, path)) throw new TypeError('Failed to fetch');
  // A question that hangs is given up, so a page says so instead of loading for ever.
  const limit = new AbortController();
  const stop = () => limit.abort();
  const timer = method === 'GET' ? setTimeout(stop, READ_MS) : undefined;
  if (method === 'GET') options.signal?.addEventListener('abort', stop, { once: true });
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: method === 'GET' ? limit.signal : options.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${newestLogin(token)}` } : {}),
        ...options.headers,
      },
    });
    // The connection can still break here, halfway through the answer.
    text = await response.text();
  } catch (reason) {
    // Stopped on purpose, which says nothing about the server.
    if (method === 'GET' && options.signal?.aborted) throw options.signal.reason;
    server.failed();
    throw limit.signal.aborted ? new TypeError('Failed to fetch') : reason;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', stop);
  }
  if (isOutage(method, response.status)) server.failed();
  else if (response.status < 500) server.worked();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    // Not from KeyRush: the sign-in page of a hotel's Wi-Fi, for example.
    if (response.ok) throw new TypeError('Failed to fetch');
    data = {};
  }
  if (!response.ok) {
    const message = data.message ?? 'Something went wrong. Please try again.';
    if (response.status === 429) noteRefusal(method, path, response.headers.get('Retry-After'), message);
    throw new RequestError(message, response.status);
  }
  return data as T;
}
