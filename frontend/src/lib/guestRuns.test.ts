import { beforeEach, describe, expect, it } from 'vitest';
import type { PracticeResult } from '../api';
import { addGuestRun, getGuestRuns, guestBest, guestSummary } from './guestRuns';

const run = (wpm: number, mode: PracticeResult['mode'] = 'time'): PracticeResult => ({
  lessonId: 'sentence-mode', mode, difficulty: 'easy', timeLimitSeconds: 30, wordCount: 0, quoteLength: 'short',
  includePunctuation: false, includeNumbers: false, wpm, accuracy: 95, mistakes: 1, durationSeconds: 30,
});

describe('guest runs', () => {
  beforeEach(() => localStorage.clear());

  it('keeps runs with the time they were played and finds the best', () => {
    addGuestRun(run(40), new Date('2026-12-14T10:00:00Z'));
    addGuestRun(run(55));
    addGuestRun(run(70, 'race'));
    expect(getGuestRuns()[0].playedAt).toBe('2026-12-14T10:00:00.000Z');
    expect(guestBest((item) => item.mode === 'time')).toBe(55);
    expect(guestBest((item) => item.mode === 'words')).toBe(0);
  });

  it('holds only the 50 most recent', () => {
    for (let index = 1; index <= 60; index += 1) addGuestRun(run(index));
    expect(getGuestRuns()).toHaveLength(50);
    expect(getGuestRuns()[0].wpm).toBe(11);
  });

  it('sums up what a guest would keep by signing up', () => {
    expect(guestSummary()).toBeNull();
    const now = new Date(2026, 11, 14, 12);
    addGuestRun(run(30), new Date(2026, 11, 10, 9));
    addGuestRun(run(42), new Date(2026, 11, 12, 9));
    addGuestRun(run(38), new Date(2026, 11, 13, 9));
    expect(guestSummary(undefined, now)).toEqual({ tests: 3, best: 42, accuracy: 95, streak: 2, minutes: 2, recent: [30, 42, 38] });
  });

  it('survives corrupt storage', () => {
    localStorage.setItem('keyrush-guest-runs', '{oops');
    expect(getGuestRuns()).toEqual([]);
  });
});
