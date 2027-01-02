import { countedSeconds } from './typingTime.js';

/** A player's lifetime figures, built up one run at a time so old runs do not need to be kept. */

export interface Run {
  _id: unknown;
  lessonId: string;
  mode?: string | null;
  language?: string | null;
  timeLimitSeconds?: number | null;
  wordCount?: number | null;
  wpm: number;
  accuracy: number;
  mistakes: number;
  durationSeconds: number;
  rawWpm?: number | null;
  consistency?: number | null;
  xpEarned?: number | null;
  keyStats?: Array<{ key: string; attempts: number; mistakes: number }> | null;
  racePlace?: number | null;
  raceSize?: number | null;
  dailyDate?: string | null;
  /** The day it was where the player lives. */
  localDate?: string | null;
  createdAt: Date;
}

export interface Best { wpm: number; accuracy: number; at: Date }

interface ModeRecord {
  runs: number;
  wpmSum: number;
  accuracySum: number;
  bestWpm: number;
  bestAccuracy: number;
  bestAt: Date;
  /** Of the best run. Missing when it was typed before these were kept. */
  bestRaw?: number;
  bestConsistency?: number;
}

export interface Day {
  date: string;
  runs: number;
  xp: number;
  /** Best ranked run of the day, by test length. */
  best: Record<string, Best>;
  /** Best attempt at the daily challenge of this date. */
  daily?: Best;
}

/** Time typed on one of the player's own calendar days. `days` above stays in UTC, as the shared tables need. */
export interface TypingDay {
  date: string;
  runs: number;
  seconds: number;
  /** Some of the day's runs were deleted before their time was counted. */
  partial?: boolean;
}

interface RaceEntry {
  id: string;
  place: number | null;
  size: number | null;
  wpm: number;
  accuracy: number;
  mistakes: number;
  durationSeconds: number;
  xpEarned: number;
  createdAt: Date;
}

export interface TotalsData {
  runs: number;
  durationSeconds: number;
  wpmSum: number;
  bestWpm: number;
  accuracySum: number;
  mistakes: number;
  xp: number;
  lastAt: Date | null;
  kinds: Record<string, number>;
  /** Keyed "time:30" or "words:25", and "hindi-time:30" for Hindi, so that no leaderboard mixes the two. Lessons are left out. */
  records: Record<string, ModeRecord>;
  lessons: Record<string, number>;
  keys: Array<{ key: string; attempts: number; mistakes: number }>;
  days: Day[];
  /** Missing on totals made before typing time was kept. */
  typing?: TypingDay[];
  race: { races: number; ranked: number; wins: number; podiums: number; placeSum: number; winStreak: number; bestWinStreak: number; bestWpm: number; wpmSum: number; recent: RaceEntry[] };
  /** Ids of the runs most recently added, so none is ever counted twice. */
  counted: string[];
}

export const RANKED_TESTS = [15, 30, 60] as const;
export const COUNTED = 50;
const HINDI = 'hindi-';
export const dayOf = (date: Date) => date.toISOString().slice(0, 10);

export function emptyTotals(): TotalsData {
  return {
    runs: 0, durationSeconds: 0, wpmSum: 0, bestWpm: 0, accuracySum: 0, mistakes: 0, xp: 0, lastAt: null,
    kinds: {}, records: {}, lessons: {}, keys: [], days: [], typing: [],
    race: { races: 0, ranked: 0, wins: 0, podiums: 0, placeSum: 0, winStreak: 0, bestWinStreak: 0, bestWpm: 0, wpmSum: 0, recent: [] },
    counted: [],
  };
}

/** Faster wins, then more accurate, then whoever got there first. */
export const beats = (next: Best, current?: Best) => !current
  || next.wpm > current.wpm
  || (next.wpm === current.wpm && (next.accuracy > current.accuracy || (next.accuracy === current.accuracy && next.at < current.at)));

function dayIn(totals: TotalsData, date: string) {
  let day = totals.days.find((item) => item.date === date);
  if (!day) {
    day = { date, runs: 0, xp: 0, best: {} };
    totals.days.push(day);
    totals.days.sort((left, right) => left.date.localeCompare(right.date));
  }
  return day;
}

/** Folds one run into the totals. Returns false, changing nothing, if it is already in them. */
export function addRun(totals: TotalsData, run: Run): boolean {
  const id = String(run._id);
  if (totals.counted.includes(id)) return false;
  totals.counted = [...totals.counted, id].slice(-COUNTED);

  const xp = run.xpEarned ?? 0;
  totals.durationSeconds += run.durationSeconds;
  // A text the player brought can be anything, so it counts as time typed but never as a speed.
  if (run.mode !== 'own') {
    totals.runs += 1;
    totals.wpmSum += run.wpm;
    totals.bestWpm = Math.max(totals.bestWpm, run.wpm);
    totals.accuracySum += run.accuracy;
    totals.mistakes += run.mistakes;
  }
  totals.xp += xp;
  if (!totals.lastAt || run.createdAt > totals.lastAt) totals.lastAt = run.createdAt;

  const isLesson = run.lessonId.startsWith('lesson-');
  const kind = isLesson ? 'lesson' : run.mode ?? 'lesson';
  totals.kinds[kind] = (totals.kinds[kind] ?? 0) + 1;

  const day = dayIn(totals, dayOf(run.createdAt));
  day.runs += 1;
  day.xp += xp;

  if (totals.typing) {
    const date = run.localDate ?? dayOf(run.createdAt);
    let typing = totals.typing.find((item) => item.date === date);
    if (!typing) {
      totals.typing.push(typing = { date, runs: 0, seconds: 0 });
      totals.typing.sort((left, right) => left.date.localeCompare(right.date));
    }
    typing.runs += 1;
    typing.seconds += countedSeconds(run);
  }

  const attempt: Best = { wpm: run.wpm, accuracy: run.accuracy, at: run.createdAt };

  const mode = run.mode ?? 'time';
  if (!isLesson && (mode === 'time' || mode === 'words')) {
    const target = mode === 'time' ? run.timeLimitSeconds ?? 30 : run.wordCount ?? 0;
    const isHindi = run.language === 'hindi';
    const name = `${isHindi ? HINDI : ''}${mode}:${target}`;
    const record: ModeRecord = totals.records[name] ?? { runs: 0, wpmSum: 0, accuracySum: 0, bestWpm: 0, bestAccuracy: 0, bestAt: run.createdAt };
    if (!record.runs || beats(attempt, { wpm: record.bestWpm, accuracy: record.bestAccuracy, at: record.bestAt })) {
      record.bestWpm = run.wpm;
      record.bestAccuracy = run.accuracy;
      record.bestAt = run.createdAt;
      // They belong to this run, so the old best's never stay behind.
      delete record.bestRaw;
      delete record.bestConsistency;
      if (typeof run.rawWpm === 'number') record.bestRaw = run.rawWpm;
      if (typeof run.consistency === 'number') record.bestConsistency = run.consistency;
    }
    record.runs += 1;
    record.wpmSum += run.wpm;
    record.accuracySum += run.accuracy;
    totals.records[name] = record;
    // Only English runs that were really saved as timed tests rank.
    if (!isHindi && run.mode === 'time' && RANKED_TESTS.includes(target as never) && beats(attempt, day.best[target])) day.best[target] = attempt;
  }

  // A lesson counts once it has been passed: accurate, and actually typed rather than left running.
  if (isLesson && run.accuracy >= 90 && run.wpm >= 5) totals.lessons[run.lessonId] = Math.max(totals.lessons[run.lessonId] ?? 0, run.wpm);

  for (const stat of run.keyStats ?? []) {
    let entry = totals.keys.find((item) => item.key === stat.key);
    if (!entry) totals.keys.push(entry = { key: stat.key, attempts: 0, mistakes: 0 });
    entry.attempts += stat.attempts;
    entry.mistakes += stat.mistakes;
  }

  if (run.dailyDate) {
    const played = dayIn(totals, run.dailyDate);
    if (beats(attempt, played.daily)) played.daily = attempt;
  }

  if (run.mode === 'race') {
    const race = totals.race;
    race.races += 1;
    race.wpmSum += run.wpm;
    race.bestWpm = Math.max(race.bestWpm, run.wpm);
    // Races saved before places were recorded count as played, but not towards wins or win rate.
    if (typeof run.racePlace === 'number') {
      race.ranked += 1;
      race.placeSum += run.racePlace;
      if (run.racePlace === 1) race.wins += 1;
      if (run.racePlace <= 3) race.podiums += 1;
      race.winStreak = run.racePlace === 1 ? race.winStreak + 1 : 0;
      race.bestWinStreak = Math.max(race.bestWinStreak, race.winStreak);
    }
    race.recent = [{
      id, place: run.racePlace ?? null, size: run.raceSize ?? null, wpm: run.wpm, accuracy: run.accuracy, mistakes: run.mistakes,
      durationSeconds: run.durationSeconds, xpEarned: xp, createdAt: run.createdAt,
    }, ...race.recent].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime()).slice(0, 10);
  }
  return true;
}

export function totalsFrom(runs: Run[]): TotalsData {
  const totals = emptyTotals();
  for (const run of [...runs].sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())) addRun(totals, run);
  return totals;
}

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;
export const average = (sum: number, count: number, places: number) => (count ? round(sum / count, places) : 0);

function recordList(totals: TotalsData, hindi: boolean) {
  return Object.entries(totals.records)
    .filter(([name]) => name.startsWith(HINDI) === hindi)
    .map(([name, record]) => {
      const [mode, target] = (hindi ? name.slice(HINDI.length) : name).split(':');
      return {
        mode: mode as 'time' | 'words',
        target: Number(target),
        runs: record.runs,
        averageWpm: average(record.wpmSum, record.runs, 2),
        bestWpm: record.bestWpm,
        bestAccuracy: record.bestAccuracy,
        bestAt: record.bestAt,
        bestRaw: record.bestRaw,
        bestConsistency: record.bestConsistency,
        averageAccuracy: average(record.accuracySum, record.runs, 1),
      };
    })
    .sort((left, right) => left.mode.localeCompare(right.mode) || left.target - right.target);
}

export const modeRecords = (totals: TotalsData) => recordList(totals, false);
export const hindiRecords = (totals: TotalsData) => recordList(totals, true);
