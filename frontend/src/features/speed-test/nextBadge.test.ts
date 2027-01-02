import { describe, expect, it } from 'vitest';
import type { GuestRun } from '../../lib/guestRuns';
import { factsFromGuest, nextBadge, type BadgeFacts } from './nextBadge';

const fresh: BadgeFacts = { tests: 0, runs: 0, best: 0, lessons: 0, races: 0, wins: 0, streak: 0, longestStreak: 0, typedToday: false };
const settled: BadgeFacts = { ...fresh, tests: 1, runs: 6, best: 38, lessons: 1, races: 1, wins: 1, streak: 1, longestStreak: 1, typedToday: true };

describe('the next badge', () => {
  it('leads a new player through a test, a lesson and a race', () => {
    expect(nextBadge(fresh)).toMatchObject({ next: { id: 'first-run' }, first: 0, earned: [] });
    expect(nextBadge({ ...fresh, tests: 1, runs: 1 })).toMatchObject({ next: { id: 'lesson-first' }, first: 1, earned: ['first-run'] });
    expect(nextBadge({ ...fresh, tests: 1, runs: 2, lessons: 1 })).toMatchObject({ next: { id: 'race-win' }, first: 2 });
  });

  it('then goes on to the nearest one', () => {
    expect(nextBadge(settled)).toMatchObject({ next: { id: 'wpm-50', why: 'Your best is 38 wpm, so 12 more to go.' }, first: null });
    expect(nextBadge({ ...settled, lessons: 4 }).next).toMatchObject({ id: 'lessons-5', why: '1 more lesson to go.' });
    expect(nextBadge({ ...settled, runs: 49 }).next?.id).toBe('runs-50');
  });

  it('asks for a day in a row only while today still counts', () => {
    const nearly = { ...settled, best: 100, runs: 50, lessons: 5, streak: 2, longestStreak: 2 };
    expect(nextBadge({ ...nearly, typedToday: false }).next).toMatchObject({ id: 'streak-3', why: 'Type today to make it 3.' });
    expect(nextBadge(nearly).next?.id).toBe('lessons-25');
  });

  it('has nothing to show once every badge is earned', () => {
    const all = nextBadge({ ...settled, best: 120, runs: 90, lessons: 25, longestStreak: 9 });
    expect(all.next).toBeNull();
    expect(all.earned).toHaveLength(15);
  });

  it('reads a guest’s runs from this browser', () => {
    const now = new Date(2026, 11, 31, 12);
    const run = (over: Partial<GuestRun>) => ({ lessonId: 'sentence-mode', mode: 'time', wpm: 30, accuracy: 95, playedAt: now.toISOString(), ...over }) as GuestRun;
    const facts = factsFromGuest([run({}), run({ lessonId: 'lesson-01', mode: 'words' }), run({ lessonId: 'lesson-01', mode: 'words' }), run({ lessonId: 'lesson-02', mode: 'words', accuracy: 60 }), run({ mode: 'race', racePlace: 2 })], now);
    expect(facts).toMatchObject({ tests: 1, runs: 5, best: 30, lessons: 1, races: 1, wins: 0, streak: 1, typedToday: true });
  });
});
