import { describe, expect, it } from 'vitest';
import { mustWait, noteRefusal } from './slowDown';

describe('slowing down when the server asks', () => {
  it('waits as long as the server said, for that kind of request only', () => {
    noteRefusal('GET', '/public/leaderboard?seconds=30', '60', 'Slow down', 1000);
    expect(mustWait('GET', '/public/users/asha', 60_999)).toBe('Slow down');
    expect(mustWait('GET', '/daily', 2000)).toBeNull();
    expect(mustWait('GET', '/public/leaderboard?seconds=15', 61_000)).toBeNull();
  });
  it('never holds back what a person presses', () => {
    noteRefusal('POST', '/auth/login', '600', 'Too many', 0);
    noteRefusal('GET', '/races/a', '60', 'Slow down', 0);
    expect(mustWait('POST', '/auth/login', 1)).toBeNull();
    expect(mustWait('POST', '/races/join', 1)).toBeNull();
  });
  it('waits 30 seconds without a time, and never longer than 5 minutes', () => {
    noteRefusal('POST', '/presence', null, 'x', 0);
    expect(mustWait('POST', '/presence', 29_999)).toBe('x');
    expect(mustWait('POST', '/presence', 30_000)).toBeNull();
    noteRefusal('GET', '/invites/incoming', '99999', 'x', 0);
    expect(mustWait('GET', '/invites/incoming', 299_999)).toBe('x');
    expect(mustWait('GET', '/invites/incoming', 300_000)).toBeNull();
  });
});
