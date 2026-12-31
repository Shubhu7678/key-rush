import { describe, expect, it } from 'vitest';
import type { GuestRun } from './guestRuns';
import { countedSeconds, goalJustReached, guestWeek, shortTime, timeNote } from './typingTime';

const week = (yesterday: number, today: number, partial = false) => [
  { date: '2026-12-30', runs: 1, seconds: yesterday, partial }, { date: '2026-12-31', runs: 1, seconds: today }];

describe('typing time', () => {
  it('notices only the run that reaches the goal', () => {
    expect(goalJustReached(week(0, 280), week(0, 310), 5)).toBe(true);
    expect(goalJustReached(week(0, 310), week(0, 340), 5)).toBe(false);
    expect(goalJustReached(week(0, 100), week(0, 200), 5)).toBe(false);
    expect(goalJustReached([{ date: '2026-12-30', runs: 1, seconds: 900 }], week(900, 310), 5)).toBe(true);
    expect(goalJustReached(undefined, week(0, 310), 5)).toBe(false);
  });

  it('names the nearest target first', () => {
    expect(timeNote(week(0, 0), 5)).toBe('5 min more to reach today’s goal');
    expect(timeNote(week(120, 90), 5)).toBe('30s more to beat yesterday');
    expect(timeNote(week(900, 120), 5)).toBe('3 min more to reach today’s goal');
    expect(timeNote(week(900, 400), 5)).toBe('9 min more to beat yesterday');
  });

  it('has only good news once both are passed', () => {
    expect(timeNote(week(400, 600), 5)).toBe('You beat yesterday by 3 min');
    expect(timeNote(week(400, 410), 5)).toBe('Today’s goal is done');
    expect(timeNote(week(0, 410), 5)).toBe('Today’s goal is done');
  });

  it('never compares with a day whose time is not known', () => {
    expect(timeNote(week(900, 400, true), 5)).toBe('Today’s goal is done');
    expect(timeNote([], 5)).toBe('');
  });

  it('counts only part of a run left open', () => {
    expect(countedSeconds({ wpm: 60, durationSeconds: 30 })).toBe(30);
    expect(countedSeconds({ wpm: 0.5, durationSeconds: 1200 })).toBe(120);
    expect(countedSeconds({ wpm: 0, durationSeconds: 120 })).toBe(0);
  });

  it('puts guest runs on the day they were played here', () => {
    const at = (date: Date) => ({ wpm: 40, durationSeconds: 30, playedAt: date.toISOString() }) as GuestRun;
    const days = guestWeek([at(new Date(2026, 11, 30, 23, 59)), at(new Date(2026, 11, 31, 0, 1)), at(new Date(2026, 11, 31, 9))], new Date(2026, 11, 31, 12));
    expect(days).toHaveLength(7);
    expect(days.slice(-2)).toEqual([{ date: '2026-12-30', runs: 1, seconds: 30 }, { date: '2026-12-31', runs: 2, seconds: 60 }]);
  });

  it('writes time briefly', () => {
    expect([45, 60, 359, 3900].map(shortTime)).toEqual(['45s', '1 min', '5 min', '1h 5m']);
  });
});
