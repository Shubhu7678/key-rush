import type { Language } from '../lib/hindi';
import type { Difficulty } from './timedText';

export type TypingMode = 'time' | 'words' | 'quote';
export type QuoteLength = 'short' | 'medium' | 'long';

export interface PracticeTextOptions {
  /** Sentences in the order they should appear. */
  sentences: string[];
  difficulty: Difficulty;
  mode: TypingMode;
  timeLimitSeconds: 10 | 15 | 30 | 60 | 120;
  wordCount: number;
  quoteLength: QuoteLength;
  includePunctuation: boolean;
  includeNumbers: boolean;
  language?: Language;
}

function reorderWords(words: string[], difficulty: Difficulty, cycle: number) {
  if (difficulty === 'easy' || words.length < 2) return words;
  const shift = difficulty === 'medium' ? cycle % words.length : (cycle * 3) % words.length;
  const rotated = [...words.slice(shift), ...words.slice(0, shift)];
  return difficulty === 'hard' && cycle % 2 === 1 ? rotated.reverse() : rotated;
}

function decorateWords(words: string[], includePunctuation: boolean, includeNumbers: boolean) {
  return words.map((original, index) => {
    let word = includePunctuation ? original.replace(/[.,!?;:।]+$/g, '') : original.replace(/[.,!?;:।'"()[\]{}]/g, '');
    if (includeNumbers && (index + 1) % 5 === 0) word = String(((index + 1) * 7) % 100);
    else if (!includeNumbers) word = word.replace(/\d/g, '');
    if (includePunctuation && (index + 1) % 3 === 0 && !/[.!?]$/.test(word)) word += ',';
    return word;
  });
}

function formatText(text: string, includePunctuation: boolean, includeNumbers: boolean, fullStop: string) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const decorated = decorateWords(words, includePunctuation, includeNumbers);
  if (includePunctuation && decorated.length) {
    decorated[decorated.length - 1] = decorated[decorated.length - 1].replace(/[,;:]$/, '') + fullStop;
  }
  return decorated.join(' ');
}

const QUOTE_SENTENCES: Record<QuoteLength, number> = { short: 3, medium: 3, long: 3 };
const TIMED_WORDS = 1000;

export function buildPracticeText(options: PracticeTextOptions) {
  const text = composeText(options);
  // Easy without punctuation means no Shift key at all.
  return options.difficulty === 'easy' && !options.includePunctuation ? text.toLowerCase() : text;
}

function composeText(options: PracticeTextOptions) {
  const { sentences, difficulty, includePunctuation, includeNumbers } = options;
  const fullStop = options.language === 'hindi' ? '।' : '.';

  if (options.mode === 'quote') {
    return sentences
      .slice(0, QUOTE_SENTENCES[options.quoteLength])
      .map((sentence) => formatText(sentence, includePunctuation, includeNumbers, fullStop))
      .join(' ');
  }

  const pool = sentences
    .map((sentence) => (includeNumbers ? sentence : sentence.replace(/\d/g, '')).trim().split(/\s+/).filter(Boolean))
    .filter((words) => words.length);
  if (!pool.length) pool.push(['practice', 'the', 'keys']);

  const targetWords = options.mode === 'words' ? Math.max(1, Math.min(500, Math.floor(options.wordCount))) : TIMED_WORDS;
  const chunks: string[][] = [];
  let count = 0;
  for (let cycle = 0; count < targetWords; cycle += 1) {
    const words = reorderWords(pool[cycle % pool.length], difficulty, cycle);
    chunks.push(words);
    count += words.length;
  }

  if (options.mode === 'words') {
    return decorateWords(chunks.flat().slice(0, targetWords), includePunctuation, includeNumbers).join(' ');
  }
  return chunks.map((words) => formatText(words.join(' '), includePunctuation, includeNumbers, fullStop)).join(' ');
}
