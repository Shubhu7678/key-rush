import { describe, expect, it } from 'vitest';
import type { KeyEvent } from '../../lib/replay';
import { drillText, missedFrom } from './drill';

describe('weak key drill', () => {
  // "the quick fox": q mistyped then fixed, x mistyped and left.
  const keys: KeyEvent[] = [[0, 0, 'the '], [1, 4, 'w'], [2, 4, ''], [3, 4, 'quick fo'], [4, 12, 'z']];

  it('finds missed keys and words, corrected ones too', () => {
    expect(missedFrom('the quick fox', keys)).toEqual({ keys: ['q', 'x'], words: ['quick', 'fox'] });
  });

  it('builds a passage with each missed word twice and words using the keys', () => {
    const words = drillText({ keys: ['q'], words: ['quick'] }).split(' ');
    expect(words.filter((word) => word === 'quick')).toHaveLength(2);
    expect(words.length).toBeGreaterThan(2);
    expect(words.every((word) => word.includes('q'))).toBe(true);
  });
});
