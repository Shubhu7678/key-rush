/** One change to the typed text: [elapsed ms, characters kept from before, characters added]. */
export type KeyEvent = [number, number, string];

export interface Replay {
  text: string;
  keys: KeyEvent[];
  seconds: number;
  playedAt: string;
}

export interface Second {
  /** Seconds into the run at which this slice ends. */
  at: number;
  /** Speed during this second alone. */
  wpm: number;
  /** Speed for the run up to this moment, worked out the same way as the final result. */
  soFar: number;
  mistakes: number;
}

const storageKey = (owner: string) => `keyrush-replay:${owner}`;

export function addKey(keys: KeyEvent[], elapsedMs: number, before: string, after: string) {
  if (before === after) return;
  let keep = 0;
  while (keep < before.length && before[keep] === after[keep]) keep += 1;
  keys.push([Math.max(0, Math.round(elapsedMs)), keep, after.slice(keep)]);
}

/** What had been typed `ms` into the run. */
export function typedAt(keys: KeyEvent[], ms: number) {
  let typed = '';
  for (const [time, keep, added] of keys) {
    if (time > ms) break;
    typed = typed.slice(0, keep) + added;
  }
  return typed;
}

/** The run cut into one-second slices. A sliver left at the end joins the slice before it. */
export function perSecond({ text, keys, seconds }: Replay): Second[] {
  const ends: number[] = [];
  for (let second = 1; second < seconds; second += 1) ends.push(second);
  if (ends.length && seconds - ends[ends.length - 1] < 0.5) ends.pop();
  ends.push(seconds);

  const correct = (typed: string) => Array.from(typed).filter((character, index) => character === text[index]).length;
  let typed = '';
  let next = 0;
  let before = 0;
  let from = 0;
  return ends.map((end) => {
    let mistakes = 0;
    for (; next < keys.length && (keys[next][0] <= end * 1000 || end === seconds); next += 1) {
      const [, keep, added] = keys[next];
      mistakes += Array.from(added).filter((character, index) => character !== text[keep + index]).length;
      typed = typed.slice(0, keep) + added;
    }
    const now = correct(typed);
    const wpm = Math.round((Math.max(0, now - before) / 5) * (60 / (end - from)));
    before = now;
    from = end;
    return { at: end, wpm, soFar: Math.round((now / 5) * (60 / end)), mistakes };
  });
}

/**
 * Where the run was fastest, read from `soFar`, the line the graph draws. The first seconds are left
 * out: a few quick letters there make a peak that means nothing.
 */
export function peakOf(seconds: Second[]) {
  let index = seconds.length > 5 ? 3 : 0;
  for (let next = index + 1; next < seconds.length; next += 1) if (seconds[next].soFar > seconds[index].soFar) index = next;
  return { index, wpm: seconds[index].soFar };
}

/**
 * How steady the speed was, 0 to 100: the less each second strays from the average, the higher.
 * The first second is the run-up and is left out. Null when the run is too short to judge.
 */
export function consistency(seconds: Second[]) {
  const speeds = seconds.slice(1).map((item) => item.wpm);
  if (speeds.length < 3) return null;
  const mean = speeds.reduce((sum, wpm) => sum + wpm, 0) / speeds.length;
  if (!mean) return null;
  const spread = Math.sqrt(speeds.reduce((sum, wpm) => sum + (wpm - mean) ** 2, 0) / speeds.length);
  return Math.max(0, Math.round((1 - spread / mean) * 100));
}

/** Speed counting every key pressed, the wrong and the corrected ones too. */
export function rawSpeed({ keys, seconds }: Pick<Replay, 'keys' | 'seconds'>) {
  const pressed = keys.reduce((total, [, , added]) => total + Array.from(added).length, 0);
  return Math.round(pressed / 5 / (Math.max(seconds, 1) / 60) * 10) / 10;
}

export function saveReplay(owner: string, replay: Replay) {
  try {
    localStorage.setItem(storageKey(owner), JSON.stringify(replay));
  } catch {
    // Storage full or blocked: the run itself is unaffected.
  }
}

export function loadReplay(owner: string): Replay | null {
  try {
    const replay = JSON.parse(localStorage.getItem(storageKey(owner)) ?? 'null') as Replay | null;
    return replay && typeof replay.text === 'string' && Array.isArray(replay.keys) && replay.seconds > 0 ? replay : null;
  } catch {
    return null;
  }
}
