import type { UserStats } from './api';

/** The first levels are quick, so that a new player sees one in their first few minutes. */
const EARLY_LEVEL_XP = [60, 120, 180];
/** After them: what level 1 would have asked, and how much more each level adds. */
const BASE_LEVEL_XP = 250;
const XP_STEP = 25;
const xpToFinish = (level: number) => EARLY_LEVEL_XP[level - 1] ?? BASE_LEVEL_XP + XP_STEP * (level - 1);
const LEVEL_TITLES: Array<[number, string]> = [
  [1, 'Newcomer'], [2, 'Key Finder'], [3, 'Steady Hands'], [4, 'Quick Fingers'], [5, 'Rhythm Keeper'],
  [7, 'Speed Seeker'], [10, 'Flow Typist'], [15, 'Keyboard Pro'], [20, 'Lightning'], [30, 'Legend'],
];

export function levelInfo(totalXp: number) {
  let intoLevel = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let levelXp = xpToFinish(1);
  while (intoLevel >= levelXp) {
    intoLevel -= levelXp;
    level += 1;
    levelXp = xpToFinish(level);
  }
  const title = [...LEVEL_TITLES].reverse().find(([from]) => level >= from)?.[1] ?? 'Newcomer';
  return { level, title, intoLevel, levelXp, toNext: levelXp - intoLevel, fraction: intoLevel / levelXp };
}

const SPEED_MILESTONES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 150, 200];
export function nextSpeedMilestone(bestWpm: number) {
  return SPEED_MILESTONES.find((target) => target > bestWpm) ?? Math.ceil((bestWpm + 1) / 50) * 50;
}

const STREAK_MILESTONES = [2, 3, 7, 14, 30, 60, 100, 365];
export function nextStreakMilestone(streak: number) {
  return STREAK_MILESTONES.find((target) => target > streak) ?? streak + 100;
}

export type AchievementIcon = 'first' | 'speed' | 'runs' | 'streak' | 'lessons' | 'race';
export type AchievementRank = 'bronze' | 'silver' | 'gold' | 'diamond';
export interface Achievement {
  rank: AchievementRank;
  id: string;
  title: string;
  description: string;
  icon: AchievementIcon;
  progress: number;
  target: number;
  unlocked: boolean;
}

type BadgeStats = Pick<UserStats, 'gamesPlayed' | 'bestWpm' | 'longestStreak' | 'lessonsCompleted'> & { raceStats?: { races: number; wins: number } };

export function buildAchievements(stats: BadgeStats | null): Achievement[] {
  const games = stats?.gamesPlayed ?? 0;
  const best = Math.round(stats?.bestWpm ?? 0);
  const streak = stats?.longestStreak ?? 0;
  const lessonsDone = stats?.lessonsCompleted ?? 0;
  const wins = stats?.raceStats?.wins ?? 0;
  const races = stats?.raceStats?.races ?? 0;
  const list: Array<Omit<Achievement, 'unlocked' | 'progress'> & { value: number }> = [
    { id: 'first-run', rank: 'bronze', title: 'First steps', description: 'Finish your first run', icon: 'first', value: games, target: 1 },
    { id: 'wpm-10', rank: 'bronze', title: '10 WPM club', description: 'Reach 10 WPM in any run', icon: 'speed', value: best, target: 10 },
    { id: 'wpm-20', rank: 'bronze', title: '20 WPM club', description: 'Reach 20 WPM in any run', icon: 'speed', value: best, target: 20 },
    { id: 'wpm-30', rank: 'bronze', title: '30 WPM club', description: 'Reach 30 WPM in any run', icon: 'speed', value: best, target: 30 },
    { id: 'wpm-50', rank: 'silver', title: '50 WPM club', description: 'Reach 50 WPM in any run', icon: 'speed', value: best, target: 50 },
    { id: 'wpm-70', rank: 'gold', title: '70 WPM club', description: 'Faster than most typists', icon: 'speed', value: best, target: 70 },
    { id: 'wpm-100', rank: 'diamond', title: 'Century', description: 'Reach 100 WPM', icon: 'speed', value: best, target: 100 },
    { id: 'runs-50', rank: 'silver', title: 'Dedicated', description: 'Finish 50 runs', icon: 'runs', value: games, target: 50 },
    { id: 'streak-3', rank: 'bronze', title: 'On a roll', description: 'Practice 3 days in a row', icon: 'streak', value: streak, target: 3 },
    { id: 'streak-7', rank: 'gold', title: 'Unstoppable', description: 'Practice 7 days in a row', icon: 'streak', value: streak, target: 7 },
    { id: 'lesson-first', rank: 'bronze', title: 'Quick learner', description: 'Finish your first lesson', icon: 'lessons', value: lessonsDone, target: 1 },
    { id: 'lessons-5', rank: 'silver', title: 'Home row hero', description: 'Finish 5 lessons', icon: 'lessons', value: lessonsDone, target: 5 },
    { id: 'lessons-25', rank: 'diamond', title: 'Graduate', description: 'Finish all 25 lessons', icon: 'lessons', value: lessonsDone, target: 25 },
    { id: 'race-first', rank: 'bronze', title: 'Off the line', description: 'Finish your first online race', icon: 'race', value: races, target: 1 },
    { id: 'race-win', rank: 'gold', title: 'First victory', description: 'Win an online race', icon: 'race', value: wins, target: 1 },
  ];
  return list.map(({ value, ...achievement }) => ({
    ...achievement,
    progress: Math.min(value, achievement.target),
    unlocked: value >= achievement.target,
  }));
}
