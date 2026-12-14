import { describe, expect, it } from 'vitest';
import { buildAchievements, levelInfo, nextSpeedMilestone, nextStreakMilestone } from './progress';

describe('progress helpers', () => {
  it('turns XP into a level with progress to the next one', () => {
    expect(levelInfo(0)).toMatchObject({ level: 1, title: 'Newcomer', intoLevel: 0, toNext: 250 });
    expect(levelInfo(350)).toMatchObject({ level: 2, title: 'Key Finder', intoLevel: 100, toNext: 150 });
    expect(levelInfo(2227).level).toBe(9);
  });

  it('points at the next milestone above the current value', () => {
    expect(nextSpeedMilestone(0)).toBe(20);
    expect(nextSpeedMilestone(58)).toBe(60);
    expect(nextSpeedMilestone(60)).toBe(70);
    expect(nextStreakMilestone(0)).toBe(2);
    expect(nextStreakMilestone(3)).toBe(7);
  });

  it('locks every achievement for a brand-new player and unlocks them from stats', () => {
    expect(buildAchievements(null).every((item) => !item.unlocked && item.progress === 0)).toBe(true);
    const unlocked = buildAchievements({ gamesPlayed: 12, bestWpm: 58, longestStreak: 3, lessonsCompleted: 7 } as never)
      .filter((item) => item.unlocked).map((item) => item.id);
    expect(unlocked).toEqual(['first-run', 'wpm-30', 'wpm-50', 'streak-3', 'lessons-5']);
  });
});
