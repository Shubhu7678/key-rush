import type { QuoteLength, TypingMode } from '../../text/practiceText';

export interface PracticeSettings {
  /** The kind of speed test. */
  mode: TypingMode;
  /** How a lesson is practised: once through, against the clock, or a number of words. */
  lessonMode: 'lesson' | 'time' | 'words';
  lessonWords: 10 | 50 | 100;
  difficulty: 'easy' | 'medium' | 'hard';
  /** The length of a timed run, shared by tests and lessons. */
  seconds: 10 | 15 | 30 | 60 | 120;
  /** One of the offered word counts, or 'custom' for the number in `customWords`. */
  wordPreset: string;
  customWords: string;
  quoteLength: QuoteLength;
  punctuation: boolean;
  numbers: boolean;
}

export const START_SETTINGS: PracticeSettings = {
  mode: 'time', lessonMode: 'time', lessonWords: 10, difficulty: 'easy', seconds: 30,
  wordPreset: '25', customWords: '25', quoteLength: 'short', punctuation: false, numbers: false,
};

/** How many words a word test has. */
export const wordGoal = ({ wordPreset, customWords }: PracticeSettings) => (wordPreset === 'custom'
  ? Math.max(1, Math.min(500, Number.parseInt(customWords, 10) || 1))
  : Number(wordPreset));

interface PastRun { lessonId: string; mode: string; timeLimitSeconds: number; wordCount: number }

/** Whether an earlier run was this same speed test. Quotes differ every time, so those only match by kind. */
export function isSameTest(run: PastRun, settings: PracticeSettings) {
  if (run.lessonId.startsWith('lesson-') || run.mode !== settings.mode) return false;
  if (settings.mode === 'time') return run.timeLimitSeconds === settings.seconds;
  if (settings.mode === 'words') return run.wordCount === wordGoal(settings);
  return true;
}
