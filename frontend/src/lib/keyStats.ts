import { fullLength } from './format';
import type { ModeStats } from '../api';
import { t } from './i18n';

export interface KeyStat {
  key: string;
  attempts: number;
  mistakes: number;
}

export interface ModeRecord {
  target: number;
  label: string;
  runs: number;
  averageWpm: number;
  averageAccuracy: number;
  bestWpm: number;
  bestAccuracy: number | null;
  bestAt: string | null;
  /** Only known for bests set since these were kept. */
  bestRaw?: number;
  bestConsistency?: number;
}

export function buildModeRecords(modeStats: ModeStats[], mode: 'time' | 'words', targets: number[]): ModeRecord[] {
  return targets.map((target) => {
    const matchingStats = modeStats.find((stat) => stat.mode === mode && stat.target === target);
    return {
      target,
      label: mode === 'time'
        ? fullLength(target)
        : t('{0} words', target),
      runs: matchingStats?.runs ?? 0,
      averageWpm: matchingStats?.averageWpm ?? 0,
      averageAccuracy: matchingStats?.averageAccuracy ?? 0,
      bestWpm: matchingStats?.bestWpm ?? 0,
      bestAccuracy: matchingStats?.bestAccuracy ?? null,
      bestAt: matchingStats?.bestAt ?? null,
      bestRaw: matchingStats?.bestRaw,
      bestConsistency: matchingStats?.bestConsistency,
    };
  });
}

export function calculateKeyStats(targetText: string, typedText: string): KeyStat[] {
  const stats = new Map<string, KeyStat>();
  const length = Math.min(targetText.length, typedText.length);

  for (let index = 0; index < length; index += 1) {
    const expected = targetText[index];
    // These pick which English lesson to practise, so Hindi letters have no place in them.
    if (/[\s\u0900-\u097f]/.test(expected)) continue;

    const key = /^[a-z]$/i.test(expected) ? expected.toLowerCase() : expected;
    const stat = stats.get(key) ?? { key, attempts: 0, mistakes: 0 };
    stat.attempts += 1;
    if (typedText[index] !== expected) stat.mistakes += 1;
    stats.set(key, stat);
  }

  return [...stats.values()];
}

export interface ActivityDay {
  date: string;
  runs: number;
  /** Time typed, or null when some of the day's runs were deleted before it was counted. */
  seconds?: number | null;
  /** Fastest timed test of the day. */
  best?: number | null;
}

/** What each shade of the grid stands for. */
export const ACTIVITY_LEVELS = [t('No runs'), t('1 run'), t('2 runs'), t('3 or 4 runs'), t('5 or more runs')];

/** Several days together. Their time is left out when it is not known for all of them. */
export function sumActivity(days: ActivityCell[]) {
  const played = days.filter(({ runs }) => runs > 0);
  return {
    runs: played.reduce((total, day) => total + day.runs, 0),
    active: played.length,
    seconds: played.some((day) => day.seconds === null) ? null : played.reduce((total, day) => total + (day.seconds ?? 0), 0),
    best: played.reduce<number | null>((top, day) => (day.best && day.best > (top ?? 0) ? day.best : top), null),
  };
}

export interface ActivityCell extends ActivityDay {
  seconds: number | null;
  best: number | null;
  level: 0 | 1 | 2 | 3 | 4;
}

export function buildActivityGrid(activityDays: ActivityDay[], today = new Date()): ActivityCell[][] {
  const played = new Map(activityDays.map((day) => [day.date, day]));
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 364);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());

  const weekCount = Math.floor((end.getTime() - start.getTime()) / (7 * 86400000)) + 1;
  return Array.from({ length: weekCount }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const date = new Date(start);
      date.setUTCDate(start.getUTCDate() + week * 7 + day);
      const dateKey = date.toISOString().slice(0, 10);
      const found = date <= end ? played.get(dateKey) : undefined;
      const runs = found?.runs ?? 0;
      const level = runs === 0 ? 0 : runs === 1 ? 1 : runs === 2 ? 2 : runs <= 4 ? 3 : 4;
      return { date: dateKey, runs, level, seconds: found?.seconds ?? null, best: found?.best ?? null };
    }),
  );
}

export function recommendLessonForKey<T extends { id: string; title: string; text: string; group: string }>(key: string, lessons: T[]) {
  const target = /^[a-z]$/i.test(key) ? key.toLowerCase() : key;
  const directMatch = lessons.find((lesson) => lesson.group !== 'Stage 6: Real Typing'
    && [...lesson.text.toLowerCase()].includes(target));
  if (directMatch) return directMatch;
  if (/^\d$/.test(target)) return lessons.find((lesson) => lesson.title === 'Number Keys');
  if (/^[a-z]$/.test(target)) return lessons.find((lesson) => lesson.title === 'All Letter Rows');
  return lessons.find((lesson) => lesson.title === 'Punctuation');
}
