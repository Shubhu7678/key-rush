import { describe, expect, it } from 'vitest';
import { advanceDeck, createSentenceDeck, sentenceBank, sentencesFor } from './sentences';

describe('Typing Modes sentence bank', () => {
  it('provides short, medium, and long sentence collections', () => {
    expect(sentenceBank.short.length).toBeGreaterThan(1);
    expect(sentenceBank.medium.length).toBeGreaterThan(1);
    expect(sentenceBank.long.length).toBeGreaterThan(1);
    expect(sentenceBank.long[0].length).toBeGreaterThan(sentenceBank.short[0].length);
  });

  it('deals every sentence once, with no duplicates', () => {
    const deck = createSentenceDeck();
    expect(new Set(deck).size).toBe(Object.values(sentenceBank).flat().length);
  });

  it('does not repeat the previous run\'s opening text on the next run', () => {
    for (const length of [undefined, 'short', 'medium', 'long'] as const) {
      const deck = createSentenceDeck();
      const next = advanceDeck(deck, 100, length);
      const shown = sentencesFor(deck, length).slice(0, 3);
      expect(sentencesFor(next, length).slice(0, 3).filter((sentence) => shown.includes(sentence))).toEqual([]);
      expect(next).toHaveLength(deck.length);
    }
  });

  it('selects a sentence independently of Beginner Learning lesson text', () => {
    expect(sentenceBank.short).not.toContain('asdf asdf fdsa asdf');
    expect(sentenceBank.medium).not.toContain('jkl; jkl; ;lkj jkl;');
  });
});
