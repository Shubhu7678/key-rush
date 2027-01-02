import { describe, expect, it } from 'vitest';
import { buildAchievements, levelInfo, nextSpeedMilestone, nextStreakMilestone } from './progress';

describe('progress helpers', () => {
  it('turns XP into a level with progress to the next one', () => {
    expect(levelInfo(0)).toMatchObject({ level: 1, title: 'Newcomer', intoLevel: 0, toNext: 60 });
    expect(levelInfo(100)).toMatchObject({ level: 2, title: 'Key Finder', intoLevel: 40, toNext: 80 });
    expect(levelInfo(360)).toMatchObject({ level: 4, intoLevel: 0, levelXp: 325 });
  });

  it('asks for more XP at every level than at the one before', () => {
    let xp = 0;
    for (let level = 1; level <= 80; level += 1) {
      const start = levelInfo(xp);
      expect(start).toMatchObject({ level, intoLevel: 0, levelXp: [60, 120, 180][level - 1] ?? 250 + 25 * (level - 1) });
      expect(levelInfo(xp + start.levelXp - 1).level).toBe(level);
      xp += start.levelXp;
    }
  });

  it('points at the next milestone above the current value', () => {
    expect(nextSpeedMilestone(0)).toBe(10);
    expect(nextSpeedMilestone(58)).toBe(60);
    expect(nextSpeedMilestone(60)).toBe(70);
    expect(nextStreakMilestone(0)).toBe(2);
    expect(nextStreakMilestone(3)).toBe(7);
  });

  it('locks every achievement for a brand-new player and unlocks them from stats', () => {
    expect(buildAchievements(null).every((item) => !item.unlocked && item.progress === 0)).toBe(true);
    const unlocked = buildAchievements({ gamesPlayed: 12, bestWpm: 58, longestStreak: 3, lessonsCompleted: 7 } as never)
      .filter((item) => item.unlocked).map((item) => item.id);
    expect(unlocked).toEqual(['first-run', 'wpm-10', 'wpm-20', 'wpm-30', 'wpm-50', 'streak-3', 'lesson-first', 'lessons-5']);
  });
});
