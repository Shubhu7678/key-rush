/**
 * What the app does when the server cannot be reached. A short failure is tried again without anyone noticing.
 * If it lasts, the app stops sending its own requests and asks one small question now and then instead. The first
 * answer starts everything again. What a person presses is always sent.
 */

/** Waits before the second and third try. */
const WAITS_MS = [500, 1500];
/** An answer that took longer than this to fail is not asked for again: the person has waited enough. */
const PATIENCE_MS = 6_000;
const ENOUGH_FAILURES = 3;
/** Several requests failing in the same moment are one blip, not a server that is down. */
const BLIP_MS = 1_000;
/** Soon at first, because most failures are short. */
const CHECKS_MS = [1_000, 3_000, 5_000, 10_000, 10_000, 20_000, 30_000];
/** A race or a room keeps asking while the server is down, but only this often. */
const LIVE_MS = 2_000;

const isLive = (path: string) => /^\/(races|rooms)(\/|$)/.test(path);
/** These ask again by themselves in a moment. */
const ASKS_AGAIN = /^\/(races|rooms|invites|presence|auth\/me|errors)(\/|$)/;
/** Sending these twice does the same as sending them once. */
const SAFE_TWICE = [/^PATCH \/auth\/me$/, /^POST \/(auth\/login|friends|certificates|challenges)$/, /^DELETE \/friends\//];

export const canRepeat = (method: string, path: string) =>
  (method === 'GET' ? !ASKS_AGAIN.test(path) : SAFE_TWICE.some((rule) => rule.test(`${method} ${path}`)));

/** No answer at all, or one saying that nobody is home. Some POST answers use these numbers for an email that failed. */
export const isOutage = (method: string, status: number | null) => status === null || (method === 'GET' && [502, 503, 504].includes(status));

/** How long to wait before trying again, or null to give up. A little different for everyone, so they do not all return at once. */
export function nextTry(tries: number, spentMs: number, random = Math.random()) {
  const wait = WAITS_MS[tries - 1];
  return wait === undefined || spentMs > PATIENCE_MS ? null : Math.round(wait * (0.8 + random * 0.4));
}

export function createSteady(check: () => Promise<boolean>, clock = { now: () => Date.now(), later: (job: () => void, ms: number): unknown => setTimeout(job, ms), cancel: (id: unknown) => clearTimeout(id as number) }) {
  let failures = 0;
  let firstAt = 0;
  let down = false;
  let checks = 0;
  let timer: unknown = null;
  const liveAt = new Map<string, number>();
  const listeners = new Set<() => void>();

  const plan = () => {
    clock.cancel(timer);
    timer = clock.later(() => void look(), CHECKS_MS[Math.min(checks++, CHECKS_MS.length - 1)]);
  };
  async function look() {
    if (!down) return;
    if (await check().catch(() => false)) worked();
    else if (down) plan();
  }
  function worked() {
    failures = 0;
    if (!down) return;
    down = false;
    clock.cancel(timer);
    liveAt.clear();
    [...listeners].forEach((listener) => listener());
  }
  return {
    worked,
    failed() {
      failures += 1;
      if (failures === 1) firstAt = clock.now();
      if (down || failures < ENOUGH_FAILURES || clock.now() - firstAt < BLIP_MS) return;
      down = true;
      checks = 0;
      plan();
    },
    /** True when this request should not be sent now. */
    holdBack(method: string, path: string) {
      if (!down) return false;
      if (!isLive(path)) return method === 'GET' || path === '/presence';
      // The last letter of a race must get through, so only the questions are slowed down.
      if (method !== 'GET' && !path.endsWith('/look')) return false;
      if (clock.now() - (liveAt.get(path) ?? -Infinity) < LIVE_MS) return true;
      liveAt.set(path, clock.now());
      return false;
    },
    /** The connection is back, or someone pressed "Try again". The next failure stops everything again. */
    tryNow() {
      if (!down) return;
      down = false;
      clock.cancel(timer);
    },
    /** Called when the server answers again after it was down. Returns how to stop listening. */
    onBack(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
