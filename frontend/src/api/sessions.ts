import { detectCountry } from '../lib/countries';
import type { Language } from '../lib/hindi';
import type { ActivityDay, KeyStat } from '../lib/keyStats';
import type { BestDay, TypingDay } from '../lib/typingTime';
import { remembered, request, timeZone } from './request';

export interface PracticeResult {
  lessonId: string;
  /** Left out for English. */
  language?: Language;
  sentence?: string;
  mode: 'lesson' | 'time' | 'words' | 'quote' | 'race' | 'daily' | 'exam' | 'own';
  dailyDate?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  timeLimitSeconds: 0 | 10 | 15 | 30 | 60 | 120 | 600 | 900;
  wordCount: number;
  quoteLength: 'short' | 'medium' | 'long';
  includePunctuation: boolean;
  includeNumbers: boolean;
  wpm: number;
  accuracy: number;
  mistakes: number;
  durationSeconds: number;
  /** Speed tests only: every key pressed, and how even the speed was (0 to 100). */
  rawWpm?: number;
  consistency?: number;
  keyStats?: KeyStat[];
  racePlace?: number;
  raceSize?: number;
  /** Exams only, and only at their real length. */
  passed?: boolean;
}

export interface SavedSession extends PracticeResult {
  _id: string;
  createdAt: string;
  xpEarned?: number;
}

export interface UserStats {
  gamesPlayed: number;
  totalDurationSeconds: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
  totalMistakes: number;
  totalXp: number;
  todayRuns: number;
  dailyDoneToday?: boolean;
  /** Minutes a day the player wants to type. */
  dailyMinutes: number;
  /** The last seven days, today last. */
  typingWeek: TypingDay[];
  /** The most time typed on one day, before today. Null until there is such a day. */
  bestDay?: BestDay | null;
  currentStreak: number;
  longestStreak: number;
  lessonsCompleted: number;
  lessonProgress: Array<{ lessonId: string; bestWpm: number }>;
  modeRecords: ModeStats[];
  /** Missing from servers older than Hindi tests. */
  hindiRecords?: ModeStats[];
  activityDays: ActivityDay[];
  keyStats: KeyStat[];
  raceStats?: RaceStats;
}

export interface RaceMatch {
  id: string;
  place: number | null;
  size: number | null;
  wpm: number;
  accuracy: number;
  mistakes: number;
  durationSeconds: number;
  xpEarned: number;
  createdAt: string;
}

export interface RaceStats {
  races: number;
  rankedRaces: number;
  wins: number;
  podiums: number;
  averagePlace: number;
  bestWpm: number;
  averageWpm: number;
  currentWinStreak: number;
  bestWinStreak: number;
  recent: RaceMatch[];
}

export interface ModeStats {
  mode: 'time' | 'words';
  target: number;
  runs: number;
  averageWpm: number;
  bestWpm: number;
  bestAccuracy?: number;
  bestAt?: string;
  bestRaw?: number;
  bestConsistency?: number;
  averageAccuracy: number;
}

export function getSessions(token: string, signal?: AbortSignal) {
  return remembered<{ sessions: SavedSession[] }>('/sessions', token, signal);
}

export function getStats(token: string, signal?: AbortSignal) {
  return request<{ stats: UserStats }>(`/sessions/stats?timeZone=${encodeURIComponent(timeZone())}`, { signal }, token);
}

/** `runId` lets the server see that a run sent twice is the same one. Use `saveRun` in unsavedRuns.ts, which never loses it. */
export function saveSession(token: string, result: PracticeResult, runId: string) {
  return request<{ session: SavedSession }>('/sessions', {
    method: 'POST',
    // A connection that hangs is given up, so the player is told where the run is.
    signal: AbortSignal.timeout?.(20_000),
    body: JSON.stringify({ ...result, runId, timeZone: timeZone() }),
  }, token);
}

/** Tells the admin dashboard a game was played without an account. Speed and mode only, never the text. */
export function reportGuestRun(clientId: string, { lessonId, mode, timeLimitSeconds, wordCount, wpm, accuracy, durationSeconds }: PracticeResult) {
  return request<void>('/guests/runs', { method: 'POST', body: JSON.stringify({ clientId, lessonId, mode, timeLimitSeconds, wordCount, wpm, accuracy, durationSeconds, country: detectCountry() }) });
}

/** Hands in runs played earlier. `settled` are the ids that need not be sent again; an older server leaves it out. */
export function importSessions(token: string, runs: Array<PracticeResult & { playedAt: string; runId?: string }>, late = false) {
  return request<{ imported: number; settled?: string[] }>('/sessions/import', { method: 'POST', body: JSON.stringify({ runs, late, timeZone: timeZone() }) }, token);
}
