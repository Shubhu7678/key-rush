import type { KeyEvent } from '../../lib/replay';
import { sentenceBank } from '../../text/sentences';

const DRILL_WORDS = 20;
const MAX_KEYS = 3;
const MAX_MISSED_WORDS = 7;

/** Keys and words typed wrong at any point in a run, including ones fixed with backspace. */
export function missedFrom(text: string, keys: KeyEvent[]) {
  const counts = new Map<string, number>();
  const words = new Set<string>();
  for (const [, keep, added] of keys) {
    for (let offset = 0; offset < added.length; offset += 1) {
      const position = keep + offset;
      const wanted = text[position];
      if (wanted === undefined || added[offset] === wanted) continue;
      if (wanted !== ' ') counts.set(wanted.toLowerCase(), (counts.get(wanted.toLowerCase()) ?? 0) + 1);
      // A missed space counts against the word it should have ended.
      const at = wanted === ' ' ? position - 1 : position;
      const start = text.lastIndexOf(' ', at) + 1;
      const end = text.indexOf(' ', at);
      const word = text.slice(start, end < 0 ? text.length : end);
      if (word) words.add(word);
    }
  }
  const missedKeys = [...counts].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])).slice(0, MAX_KEYS).map(([key]) => key);
  return { keys: missedKeys, words: [...words].slice(0, MAX_MISSED_WORDS) };
}

/** Every wrong character typed during a run, the ones later fixed included. */
export function wrongStrokes(text: string, keys: KeyEvent[]) {
  return keys.reduce((total, [, keep, added]) => total + Array.from(added).filter((character, offset) => character !== text[keep + offset]).length, 0);
}

const bankWords = [...new Set(Object.values(sentenceBank).flat().join(' ').toLowerCase().match(/[a-z]{3,}/g) ?? [])];

function shuffled<T>(items: T[], random: () => number) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

/** A short passage: every missed word twice, topped up with words that use the missed keys. */
export function drillText({ keys, words }: ReturnType<typeof missedFrom>, random: () => number = Math.random) {
  const wanted = (word: string) => keys.filter((key) => word.includes(key)).length;
  // Words holding more of the missed keys come first.
  const extra = shuffled(bankWords.filter((word) => wanted(word) && !words.includes(word)), random).sort((left, right) => wanted(right) - wanted(left));
  const picked = [...words, ...words, ...extra].slice(0, DRILL_WORDS);
  return shuffled(picked, random).join(' ');
}
