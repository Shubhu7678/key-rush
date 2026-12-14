import { beforeEach, describe, expect, it } from 'vitest';
import type { PracticeResult } from './api';
import { addGuestRun, getGuestRuns, guestBest } from './guestRuns';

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

  it('survives corrupt storage', () => {
    localStorage.setItem('keyrush-guest-runs', '{oops');
    expect(getGuestRuns()).toEqual([]);
  });
});
