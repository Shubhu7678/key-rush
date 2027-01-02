import { describe, expect, it } from 'vitest';
import { easyHindiSentences, hindiSentences } from '../text/hindiSentences';
import { buildPracticeText } from '../text/practiceText';
import { advanceDeck, createSentenceDeck, sentencesFor } from '../text/sentences';
import { calculateKeyStats } from './keyStats';
import { drawnLetters, readTyped } from './hindi';

const all = [easyHindiSentences, hindiSentences].flatMap((bank) => Object.values(bank).flat());
const options = { sentences: all, difficulty: 'easy', mode: 'words', timeLimitSeconds: 30, wordCount: 60, quoteLength: 'short', includePunctuation: false, includeNumbers: false, language: 'hindi' } as const;

describe('Hindi typing', () => {
  it('keeps joined letters and their vowel signs in one piece', () => {
    expect(drawnLetters('नमस्ते हिंदी')).toEqual(['न', 'म', 'स्ते', ' ', 'हिं', 'दी']);
    expect(drawnLetters('क्षत्रिय पढ़ो।')).toEqual(['क्ष', 'त्रि', 'य', ' ', 'प', 'ढ़ो', '।']);
    expect(drawnLetters('cat')).toEqual(['c', 'a', 't']);
    for (const sentence of all) {
      expect(drawnLetters(sentence).join('')).toBe(sentence);
      // No piece starts with a sign that needs a letter before it.
      expect(drawnLetters(sentence).filter((piece) => /^[\u0900-\u0903\u093a-\u093c\u093e-\u094f]/.test(piece))).toEqual([]);
    }
  });

  it('accepts what different Hindi keyboards type', () => {
    expect(readTyped('पढ़ो 42', 'प\u095dो ४२')).toBe('पढ़ो 42'.normalize('NFC'));
    expect(readTyped('क्ष', 'क्\u200dष')).toBe('क्ष');
    expect(readTyped('abc', 'अ')).toBe('अ');
  });

  it('has clean sentences with no repeats', () => {
    expect(new Set(all).size).toBe(all.length);
    for (const sentence of all) {
      expect(sentence).toBe(sentence.normalize('NFC'));
      expect(sentence).toMatch(/^[\u0900-\u0963, ]+।$/);
      expect(sentence).not.toContain('  ');
    }
  });

  it('leaves the full stop out unless punctuation is on', () => {
    expect(buildPracticeText(options)).not.toMatch(/[।,]/);
    const punctuated = buildPracticeText({ ...options, mode: 'quote', includePunctuation: true });
    expect(punctuated).toMatch(/।$/);
    expect(punctuated).not.toMatch(/[.]|।,|,।/);
    expect(buildPracticeText({ ...options, includeNumbers: true })).toMatch(/\d/);
  });

  it('deals Hindi from its own deck', () => {
    const deck = createSentenceDeck('hindi');
    expect(new Set(deck)).toEqual(new Set(all));
    const short = sentencesFor(deck, 'short', true, 'hindi');
    expect(new Set(short)).toEqual(new Set(easyHindiSentences.short));
    expect(sentencesFor(advanceDeck(deck, 10, 'short', true, 'hindi'), 'short', true, 'hindi')[0]).not.toBe(short[0]);
  });

  it('keeps Hindi letters out of the key figures, which pick English lessons', () => {
    expect(calculateKeyStats('कa', 'खa')).toEqual([{ key: 'a', attempts: 1, mistakes: 0 }]);
  });
});
