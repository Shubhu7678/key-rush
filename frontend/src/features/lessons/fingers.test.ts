import { describe, expect, it } from 'vitest';
import { getKeyHint } from './fingers';
import { lessons } from './lessons';

describe('getKeyHint', () => {
  it('has a hint for every character in every lesson', () => {
    const missing = lessons.flatMap((lesson) => Array.from(lesson.text)).filter((character) => !getKeyHint(character));
    expect(missing).toEqual([]);
  });

  it('maps keys to the right finger and marks shifted characters', () => {
    expect(getKeyHint('a')).toEqual({ key: 'a', hand: 'left', finger: 'little finger', shift: false });
    expect(getKeyHint('?')).toEqual({ key: '/', hand: 'right', finger: 'little finger', shift: true });
    expect(getKeyHint('T')?.shift).toBe(true);
    expect(getKeyHint(' ')?.finger).toBe('thumb');
  });
});
