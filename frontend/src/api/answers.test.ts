import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changesAnswers, forgetAnswers, known, recent } from './answers';

beforeEach(() => { vi.useFakeTimers(); forgetAnswers(); });
afterEach(() => { vi.useRealTimers(); });

describe('recent answers', () => {
  it('asks once while an answer is fresh, and again after that', async () => {
    const ask = vi.fn(async () => ask.mock.calls.length);
    expect(await recent('a', 1000, ask)).toBe(1);
    expect(await recent('a', 1000, ask)).toBe(1);
    vi.advanceTimersByTime(1000);
    expect(known('a')).toEqual({ value: 1, ageMs: 1000 });
    expect(await recent('a', 1000, ask)).toBe(2);
  });
  it('does not keep a failure', async () => {
    const ask = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValue('yes');
    await expect(recent('b', 1000, ask)).rejects.toThrow('no');
    expect(await recent('b', 1000, ask)).toBe('yes');
  });
  it('never keeps an answer that was on its way while something was saved', async () => {
    let answer = (_: string) => {};
    const old = recent('c', 1000, () => new Promise<string>((resolve) => { answer = resolve; }));
    forgetAnswers();
    const next = recent('c', 1000, async () => 'new');
    answer('old');
    expect(await old).toBe('old');
    expect(await next).toBe('new');
    expect(known('c')?.value).toBe('new');
  });
  it('forgets after a save, but not after a race update', () => {
    expect(changesAnswers('POST', '/sessions')).toBe(true);
    expect(changesAnswers('DELETE', '/friends/a')).toBe(true);
    expect(changesAnswers('PATCH', '/auth/me')).toBe(true);
    expect(changesAnswers('POST', '/races/a/progress')).toBe(false);
    expect(changesAnswers('POST', '/presence')).toBe(false);
    expect(changesAnswers('GET', '/sessions')).toBe(false);
  });
});
