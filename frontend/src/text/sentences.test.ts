import { describe, expect, it } from 'vitest';
import { easySentences } from './easySentences';
import { advanceDeck, createSentenceDeck, saveSentenceDeck, sentenceBank, sentencesFor } from './sentences';

describe('Typing Modes sentence bank', () => {
  it('provides short, medium, and long sentence collections', () => {
    expect(sentenceBank.short.length).toBeGreaterThan(1);
    expect(sentenceBank.medium.length).toBeGreaterThan(1);
    expect(sentenceBank.long.length).toBeGreaterThan(1);
    expect(sentenceBank.long[0].length).toBeGreaterThan(sentenceBank.short[0].length);
  });

  it('deals every sentence once, with no duplicates', () => {
    const deck = createSentenceDeck();
    expect(new Set(deck).size).toBe(Object.values(sentenceBank).flat().length + Object.values(easySentences).flat().length);
    expect(deck).toHaveLength(new Set(deck).size);
  });

  it('has at least a hundred sentences of each length, without digits', () => {
    for (const sentences of Object.values(sentenceBank)) expect(sentences.length).toBeGreaterThanOrEqual(100);
    expect(Object.values(sentenceBank).flat().join(' ')).not.toMatch(/\d/);
  });

  it('keeps Easy to short words, and deals it apart from the rest', () => {
    const easy = Object.values(easySentences).flat();
    const words = easy.join(' ').toLowerCase().match(/[a-z]+/g)!;
    expect(words.filter((word) => word.length > 6).length / words.length).toBeLessThan(0.05);
    expect(Math.max(...words.map((word) => word.length))).toBeLessThanOrEqual(9);
    expect(easy.join(' ')).not.toMatch(/\d/);
    const deck = createSentenceDeck();
    expect(sentencesFor(deck, undefined, true).sort()).toEqual([...easy].sort());
    expect(sentencesFor(deck).some((sentence) => easy.includes(sentence))).toBe(false);
  });

  it('carries the order over to the next visit', () => {
    const next = advanceDeck(createSentenceDeck(), 100);
    saveSentenceDeck(next);
    expect(createSentenceDeck()).toEqual(next);
    localStorage.clear();
  });

  it('uses every sentence before any comes round again', () => {
    let deck = createSentenceDeck();
    const seen = new Set<string>();
    for (let run = 0; run < 25; run += 1) {
      const first = sentencesFor(deck)[0];
      expect(seen.has(first)).toBe(false);
      seen.add(first);
      deck = advanceDeck(deck, 250);
    }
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
