import { describe, expect, it } from 'vitest';
import { getResultHeadline, getWeakKeys } from './results';

describe('getWeakKeys', () => {
  it('returns only missed keys, most mistakes first, then highest miss rate', () => {
    const keys = getWeakKeys([
      { key: 'a', attempts: 10, mistakes: 0 },
      { key: 's', attempts: 10, mistakes: 2 },
      { key: 'd', attempts: 4, mistakes: 2 },
      { key: 'f', attempts: 10, mistakes: 5 },
      { key: 'j', attempts: 10, mistakes: 1 },
    ]);
    expect(keys.map((stat) => stat.key)).toEqual(['f', 'd', 's']);
  });
});

describe('getResultHeadline', () => {
  it('asks for a retry below 90% accuracy', () => {
    expect(getResultHeadline(89)).toContain('try once more');
    expect(getResultHeadline(90)).toContain('complete');
    expect(getResultHeadline(97)).toContain('Excellent');
  });
});
