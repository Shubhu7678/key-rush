import type { UserStats } from '../api';
import { t } from './i18n';

/** The first levels are quick, so that a new player sees one in their first few minutes. */
const EARLY_LEVEL_XP = [60, 120, 180];
/** After them: what level 1 would have asked, and how much more each level adds. */
const BASE_LEVEL_XP = 250;
const XP_STEP = 25;
const xpToFinish = (level: number) => EARLY_LEVEL_XP[level - 1] ?? BASE_LEVEL_XP + XP_STEP * (level - 1);
const LEVEL_TITLES: Array<[number, string]> = [
  [1, t('Newcomer')], [2, t('Key Finder')], [3, t('Steady Hands')], [4, t('Quick Fingers')], [5, t('Rhythm Keeper')],
  [7, t('Speed Seeker')], [10, t('Flow Typist')], [15, t('Keyboard Pro')], [20, t('Lightning')], [30, t('Legend')],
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
  const title = [...LEVEL_TITLES].reverse().find(([from]) => level >= from)?.[1] ?? t('Newcomer');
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

type AchievementIcon = 'first' | 'speed' | 'runs' | 'streak' | 'lessons' | 'race';
type AchievementRank = 'bronze' | 'silver' | 'gold' | 'diamond';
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
    { id: 'first-run', rank: 'bronze', title: t('First steps'), description: t('Finish your first run'), icon: 'first', value: games, target: 1 },
    { id: 'wpm-10', rank: 'bronze', title: t('{0} WPM club', 10), description: t('Reach 10 WPM in any run'), icon: 'speed', value: best, target: 10 },
    { id: 'wpm-20', rank: 'bronze', title: t('{0} WPM club', 20), description: t('Reach 20 WPM in any run'), icon: 'speed', value: best, target: 20 },
    { id: 'wpm-30', rank: 'bronze', title: t('{0} WPM club', 30), description: t('Reach 30 WPM in any run'), icon: 'speed', value: best, target: 30 },
    { id: 'wpm-50', rank: 'silver', title: t('{0} WPM club', 50), description: t('Reach 50 WPM in any run'), icon: 'speed', value: best, target: 50 },
    { id: 'wpm-70', rank: 'gold', title: t('{0} WPM club', 70), description: t('Faster than most typists'), icon: 'speed', value: best, target: 70 },
    { id: 'wpm-100', rank: 'diamond', title: t('Century'), description: t('Reach 100 WPM'), icon: 'speed', value: best, target: 100 },
    { id: 'runs-50', rank: 'silver', title: t('Dedicated'), description: t('Finish 50 runs'), icon: 'runs', value: games, target: 50 },
    { id: 'streak-3', rank: 'bronze', title: t('On a roll'), description: t('Practice 3 days in a row'), icon: 'streak', value: streak, target: 3 },
    { id: 'streak-7', rank: 'gold', title: t('Unstoppable'), description: t('Practice 7 days in a row'), icon: 'streak', value: streak, target: 7 },
    { id: 'lesson-first', rank: 'bronze', title: t('Quick learner'), description: t('Finish your first lesson'), icon: 'lessons', value: lessonsDone, target: 1 },
    { id: 'lessons-5', rank: 'silver', title: t('Home row hero'), description: t('Finish 5 lessons'), icon: 'lessons', value: lessonsDone, target: 5 },
    { id: 'lessons-25', rank: 'diamond', title: t('Graduate'), description: t('Finish all 25 lessons'), icon: 'lessons', value: lessonsDone, target: 25 },
    { id: 'race-first', rank: 'bronze', title: t('Off the line'), description: t('Finish your first online race'), icon: 'race', value: races, target: 1 },
    { id: 'race-win', rank: 'gold', title: t('First victory'), description: t('Win an online race'), icon: 'race', value: wins, target: 1 },
  ];
  return list.map(({ value, ...achievement }) => ({
    ...achievement,
    progress: Math.min(value, achievement.target),
    unlocked: value >= achievement.target,
  }));
}
