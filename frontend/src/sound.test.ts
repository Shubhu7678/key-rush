import { describe, expect, it } from 'vitest';
import { isMiss } from './sound';

describe('typing sounds', () => {
  it('only treats a newly typed wrong character as a miss', () => {
    expect(isMiss('cat', 'c', 'cx')).toBe(true);
    expect(isMiss('cat', 'c', 'ca')).toBe(false);
    expect(isMiss('cat', 'cx', 'c')).toBe(false);
  });
});
