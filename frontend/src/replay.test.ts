import { describe, expect, it } from 'vitest';
import { addKey, consistency, peakOf, perSecond, rawSpeed, typedAt, type KeyEvent, type Second } from './replay';

describe('replay', () => {
  const keys: KeyEvent[] = [];
  addKey(keys, 0, '', 'h');
  addKey(keys, 400, 'h', 'hx');
  addKey(keys, 1200, 'hx', 'h');
  addKey(keys, 1500, 'h', 'he');

  it('rebuilds the typed text, backspaces included', () => {
    expect(typedAt(keys, 500)).toBe('hx');
    expect(typedAt(keys, 1300)).toBe('h');
    expect(typedAt(keys, 2000)).toBe('he');
  });

  it('gives speed and mistakes for each second', () => {
    expect(perSecond({ text: 'hello', keys, seconds: 2, playedAt: '' })).toEqual([
      { at: 1, wpm: 12, soFar: 12, mistakes: 1 },
      { at: 2, wpm: 12, soFar: 12, mistakes: 0 },
    ]);
  });

  it('folds a sliver at the end into the last second', () => {
    expect(perSecond({ text: 'hello', keys, seconds: 2.2, playedAt: '' }).map((item) => item.at)).toEqual([1, 2.2]);
  });

  const run = (speeds: number[]): Second[] => speeds.map((soFar, index) => ({ at: index + 1, wpm: soFar, soFar, mistakes: 0 }));

  it('finds the fastest second and how far the run fell after it', () => {
    // The 150 in the opening seconds is run-up, not a peak.
    expect(peakOf(run([150, 90, 80, 90, 110, 104, 92, 96]))).toEqual({ index: 4, wpm: 110 });
  });

  it('finds the peak of a run that ends at its fastest', () => {
    expect(peakOf(run([40, 50, 60, 70, 80, 90]))).toEqual({ index: 5, wpm: 90 });
  });

  it('scores a steady run 100, an uneven one lower, and a tiny one not at all', () => {
    expect(consistency(run([10, 80, 80, 80, 80]))).toBe(100);
    expect(consistency(run([10, 40, 120, 40, 120]))).toBe(50);
    expect(consistency(run([10, 80, 80]))).toBeNull();
  });
});

describe('raw speed', () => {
  it('counts wrong and corrected keys too', () => {
    // "cst" fixed to "cat": five keys pressed in 12 seconds.
    expect(rawSpeed({ keys: [[0, 0, 'c'], [100, 1, 's'], [200, 2, 't'], [300, 1, ''], [400, 1, 'a'], [500, 2, 't']], seconds: 12 })).toBe(5);
  });
});
