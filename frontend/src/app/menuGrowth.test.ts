import { describe, expect, it } from 'vitest';
import { hasGrown } from './menuGrowth';

const none = { gamesPlayed: 0, typingWeek: [] };
const base = { signedIn: false, stats: null, guestRuns: 0, remembered: null };

describe('menu growth', () => {
  it('starts small for a new visitor and grows after one test', () => {
    expect(hasGrown(base)).toBe(false);
    expect(hasGrown({ ...base, guestRuns: 1 })).toBe(true);
  });
  it('goes by the account when signed in', () => {
    expect(hasGrown({ ...base, signedIn: true, stats: none, remembered: true })).toBe(false);
    expect(hasGrown({ ...base, signedIn: true, stats: { ...none, gamesPlayed: 1 }, remembered: false })).toBe(true);
  });
  it('holds still while the account loads and after signing out', () => {
    expect(hasGrown({ ...base, signedIn: true, remembered: false })).toBe(false);
    expect(hasGrown({ ...base, signedIn: true })).toBe(true);
    expect(hasGrown({ ...base, remembered: true })).toBe(true);
  });
});
