import { describe, expect, it } from 'vitest';
import { EXAMS, examPassage, examVerdict, pressesNeeded, scoreExam } from './exam';

const passage = 'The river runs under the old stone bridge and past the quiet mill.';

describe('exam marking', () => {
  it('finds nothing wrong in a clean copy, whatever the line breaks', () => {
    const score = scoreExam(passage, passage.replace(' under ', '\nunder '), 1, false);
    expect(score).toMatchObject({ mistakes: 0, errorPercent: 0, words: 13, presses: passage.length });
    expect(score.netWpm).toBe(score.grossWpm);
  });

  it('counts a word left out, a word too many and a wrong word once each', () => {
    expect(scoreExam(passage, passage.replace('old ', ''), 1, false).slips).toEqual([{ wanted: 'old', typed: '' }]);
    expect(scoreExam(passage, passage.replace('old ', 'old old '), 1, false).mistakes).toBe(1);
    expect(scoreExam(passage, passage.replace('stone', 'stoen'), 1, false).slips).toEqual([{ wanted: 'stone', typed: 'stoen' }]);
  });

  it('does not mind that time ran out in the middle of a word', () => {
    expect(scoreExam(passage, 'The river ru', 1, true).mistakes).toBe(0);
    expect(scoreExam(passage, 'The river xu', 1, true).mistakes).toBe(1);
    expect(scoreExam(passage, 'The river ru', 1, false).mistakes).toBe(1);
  });

  it('marks nothing typed as failed', () => {
    const score = scoreExam(passage, '', 10, true);
    expect(score).toMatchObject({ mistakes: 0, words: 0, netWpm: 0 });
    expect(examVerdict(EXAMS[0], score, 10, 5).passed).toBe(false);
  });

  it('needs both the speed and few enough mistakes', () => {
    const ssc = EXAMS[0];
    expect(pressesNeeded(ssc, 10)).toBe(1750);
    const score = { presses: 1750, words: 300, mistakes: 15, errorPercent: 5, grossWpm: 35, netWpm: 33, slips: [] };
    expect(examVerdict(ssc, score, 10, 5).passed).toBe(true);
    expect(examVerdict(ssc, { ...score, presses: 1749 }, 10, 5).passed).toBe(false);
    expect(examVerdict(ssc, { ...score, errorPercent: 5.1 }, 10, 5)).toEqual({ fastEnough: true, cleanEnough: false, passed: false });
  });

  it('gives enough to type, and a data entry passage of about the right length', () => {
    expect(examPassage(EXAMS[0], 10).length).toBeGreaterThan(5000);
    const length = examPassage(EXAMS[2], 15).length;
    expect(length).toBeGreaterThanOrEqual(2000);
    expect(length).toBeLessThan(2300);
  });

  it('marks a very long run quickly', () => {
    const long = examPassage(EXAMS[0], 10);
    const start = performance.now();
    expect(scoreExam(long, long.replace(/river|farm/g, ''), 10, false).words).toBeGreaterThan(1000);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
