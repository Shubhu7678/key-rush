import { describe, expect, it, vi } from 'vitest';
import { canRepeat, createSteady, isOutage, nextTry } from './steady';

function setup(answers: boolean[] = []) {
  let now = 0;
  let job: { run: () => void; at: number } | null = null;
  const check = vi.fn(async () => answers.shift() ?? false);
  const steady = createSteady(check, { now: () => now, later: (run, ms) => { job = { run, at: now + ms }; return job; }, cancel: () => { job = null; } });
  const pass = async (ms: number) => {
    const end = now + ms;
    while (job && job.at <= end) { const next = job; job = null; now = next.at; next.run(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }
    now = end;
  };
  const goDown = async () => { steady.failed(); await pass(1000); steady.failed(); steady.failed(); };
  return { steady, check, pass, goDown };
}

describe('a server that cannot be reached', () => {
  it('is left alone after three failures, but not after one blip', async () => {
    const { steady, pass } = setup();
    for (let i = 0; i < 5; i += 1) steady.failed();
    expect(steady.holdBack('GET', '/daily')).toBe(false);
    await pass(1000);
    steady.failed();
    expect(steady.holdBack('GET', '/daily')).toBe(true);
    expect(steady.holdBack('POST', '/presence')).toBe(true);
    expect(steady.holdBack('POST', '/auth/login')).toBe(false);
  });
  it('starts again with an answer in between', async () => {
    const { steady, pass } = setup();
    steady.failed(); await pass(1000); steady.failed(); steady.worked(); steady.failed();
    expect(steady.holdBack('GET', '/daily')).toBe(false);
  });
  it('is asked less and less often, and pages hear when it is back', async () => {
    const { steady, check, pass, goDown } = setup([false, false, true]);
    const back = vi.fn();
    steady.onBack(back);
    await goDown();
    await pass(1_000); expect(check).toHaveBeenCalledTimes(1);
    await pass(3_000); expect(check).toHaveBeenCalledTimes(2);
    expect(back).not.toHaveBeenCalled();
    await pass(5_000); expect(check).toHaveBeenCalledTimes(3);
    expect(back).toHaveBeenCalledTimes(1);
    expect(steady.holdBack('GET', '/daily')).toBe(false);
    await pass(600_000); expect(check).toHaveBeenCalledTimes(3);
  });
  it('keeps a race going, more slowly', async () => {
    const { steady, pass, goDown } = setup();
    await goDown();
    expect(steady.holdBack('GET', '/races/a')).toBe(false);
    expect(steady.holdBack('GET', '/races/a')).toBe(true);
    expect(steady.holdBack('POST', '/races/a/progress')).toBe(false);
    await pass(2000);
    expect(steady.holdBack('GET', '/races/a')).toBe(false);
  });
  it('can be tried at once, and one more failure stops it again', async () => {
    const { steady, goDown } = setup();
    await goDown();
    steady.tryNow();
    expect(steady.holdBack('GET', '/daily')).toBe(false);
    steady.failed();
    expect(steady.holdBack('GET', '/daily')).toBe(true);
  });
});

describe('trying again', () => {
  it('repeats only what is safe to send twice', () => {
    expect(canRepeat('GET', '/public/leaderboard?seconds=30')).toBe(true);
    expect(canRepeat('GET', '/races/a')).toBe(false);
    expect(canRepeat('PATCH', '/auth/me')).toBe(true);
    for (const path of ['/sessions', '/auth/signup', '/auth/forgot', '/rooms', '/invites', '/challenges/abc/result', '/friends/1/accept']) expect(canRepeat('POST', path)).toBe(false);
    expect(canRepeat('DELETE', '/auth/me')).toBe(false);
  });
  it('waits a little longer each time and gives up after three tries or six seconds', () => {
    expect(nextTry(1, 10, 0.5)).toBe(500);
    expect(nextTry(2, 600, 0.5)).toBe(1500);
    expect(nextTry(3, 2200, 0.5)).toBeNull();
    expect(nextTry(1, 8000, 0.5)).toBeNull();
  });
  it('does not take a failed email for a server that is down', () => {
    expect(isOutage('POST', 502)).toBe(false);
    expect(isOutage('GET', 503)).toBe(true);
    expect(isOutage('GET', 500)).toBe(false);
    expect(isOutage('POST', null)).toBe(true);
  });
});
