import { describe, expect, it } from 'vitest';
import { addKey, biggestDrop, perSecond, typedAt, type KeyEvent, type Second } from './replay';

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

  it('finds where the speed fell, and nothing in a steady run', () => {
    const run = (speeds: number[]): Second[] => speeds.map((wpm, index) => ({ at: index + 1, wpm, soFar: wpm, mistakes: 0 }));
    expect(biggestDrop(run([40, 80, 80, 80, 80, 30, 30, 30, 70]))).toEqual({ index: 5, from: 80, to: 30 });
    expect(biggestDrop(run([40, 80, 82, 78, 80, 81, 79, 80]))).toBeNull();
  });
});
