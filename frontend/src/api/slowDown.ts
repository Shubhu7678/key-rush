/**
 * When the server answers "too many requests", nothing more of that kind is sent until the time it named.
 * Only for things the app asks by itself. What a person presses is always sent, so they get a real answer.
 */
const UNKNOWN_WAIT_MS = 30_000;
const LONGEST_WAIT_MS = 5 * 60_000;
const until = new Map<string, { time: number; message: string }>();

/** '/public/leaderboard?seconds=30' and '/public/users/asha' are limited together, so they wait together. */
const kindOf = (path: string) => path.split(/[/?]/)[1] ?? '';

const askedByApp = (method: string, path: string) => method === 'GET' || path === '/presence';

export function noteRefusal(method: string, path: string, retryAfter: string | null, message: string, now = Date.now()) {
  if (!askedByApp(method, path)) return;
  const seconds = Number(retryAfter);
  const wait = retryAfter && Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, LONGEST_WAIT_MS) : UNKNOWN_WAIT_MS;
  until.set(`${method} ${kindOf(path)}`, { time: now + wait, message });
}

/** The server's own message while it has asked for quiet, otherwise null. */
export function mustWait(method: string, path: string, now = Date.now()) {
  if (!askedByApp(method, path)) return null;
  const key = `${method} ${kindOf(path)}`;
  const pause = until.get(key);
  if (!pause) return null;
  if (now < pause.time) return pause.message;
  until.delete(key);
  return null;
}
