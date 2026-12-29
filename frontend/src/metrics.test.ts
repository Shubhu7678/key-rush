import { describe, expect, it } from 'vitest';
import { calculateMetrics } from './metrics';

describe('calculateMetrics', () => {
  it('counts correct characters, mistakes, accuracy, and words per minute', () => {
    expect(calculateMetrics('asdf', 'asxf', 60)).toEqual({
      wpm: 0.6,
      accuracy: 75,
      mistakes: 1,
      correctCharacters: 3,
      typedCharacters: 4,
    });
  });

  it('counts extra characters as mistakes and keeps empty accuracy at 100%', () => {
    expect(calculateMetrics('as', 'asdf', 30)).toMatchObject({
      mistakes: 2,
      correctCharacters: 2,
      accuracy: 50,
    });
    expect(calculateMetrics('as', '', 0)).toMatchObject({ accuracy: 100, wpm: 0, mistakes: 0 });
  });

  it('never rounds up to 100% when something is wrong', () => {
    const passage = 'a'.repeat(224);
    expect(calculateMetrics(passage, `${'a'.repeat(223)}b`, 30)).toMatchObject({ accuracy: 99, mistakes: 1 });
    expect(calculateMetrics(passage, passage, 30).accuracy).toBe(100);
  });
});
