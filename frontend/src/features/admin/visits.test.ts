import { describe, expect, it } from 'vitest';
import { ordinal } from '../../lib/format';
import { groupVisits, readLog, type Log } from './visits';

const start = Date.parse('2026-12-29T12:00:00Z');
let id = 0;
const log = (minutesAgo: number, type: string, message: string, more: Partial<Log> = {}): Log => ({ id: String(++id), type, message, at: new Date(start - minutesAgo * 60000).toISOString(), ...more });

describe('readLog', () => {
  it('reads older events from their sentence', () => {
    expect(readLog(log(0, 'run', 'SANJAY finished a 15s test at 92 WPM'))).toMatchObject({ who: 'SANJAY', what: '15 second test', wpm: 92, kind: 'test' });
    expect(readLog(log(0, 'run', 'Shubham aswal finished a race in place 2 at 81 WPM'))).toMatchObject({ who: 'Shubham aswal', what: 'Race, 2nd place', wpm: 81, kind: 'race', place: 2 });
    expect(readLog(log(0, 'run', 'Guest 4f2a finished a 25-word test at 40 WPM'))).toMatchObject({ who: 'Guest 4f2a', what: '25 word test' });
    expect(readLog(log(0, 'run', 'A finished the daily challenge at 40 WPM')).what).toBe('Daily challenge');
    expect(readLog(log(0, 'signup', 'Meera signed up with Google'))).toMatchObject({ who: 'Meera', what: 'Signed up with Google', kind: 'signup', wpm: null });
    expect(readLog(log(0, 'challenge', "Someone beat Meera's challenge"))).toMatchObject({ who: 'Someone', kind: 'other', wpm: null });
  });
  it('trusts the saved name when it looks like an action', () => {
    expect(readLog(log(0, 'run', 'I finished it finished a 30s test at 50 WPM', { who: 'I finished it', wpm: 50 }))).toMatchObject({ who: 'I finished it', what: '30 second test', wpm: 50 });
  });
  it('names places', () => expect([1, 2, 3, 4, 11, 12, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '22nd']));
});

describe('groupVisits', () => {
  const logs = [
    log(0, 'run', 'Rohan finished a 15s test at 92 WPM', { person: 'r' }),
    log(1, 'run', 'Meera finished a 15s test at 60 WPM', { person: 'm' }),
    log(2, 'run', 'Rohan finished a 30s test at 71 WPM', { person: 'r' }),
    log(30, 'login', 'Rohan signed in', { person: 'r' }),
    log(200, 'run', 'Rohan finished a race in place 2 at 80 WPM', { person: 'r' }),
  ];
  it('joins one person’s events, even with others in between, until a long gap', () => {
    const visits = groupVisits(logs);
    expect(visits.map((visit) => [visit.who, visit.summary])).toEqual([['Rohan', '2 tests. Signed in'], ['Meera', '15 second test'], ['Rohan', 'Race, 2nd place']]);
    expect(visits[0].speeds).toEqual([71, 92]);
    expect(visits[0].best).toBe(92);
  });
  it('keeps the visit’s id when a new event arrives', () => {
    const newer = log(-1, 'run', 'Rohan finished a 15s test at 95 WPM', { person: 'r' });
    expect(groupVisits([newer, ...logs])[0].id).toBe(groupVisits(logs)[0].id);
  });
  it('filters, and never joins unnamed people', () => {
    expect(groupVisits(logs, (kind) => kind === 'race')).toHaveLength(1);
    expect(groupVisits([log(0, 'challenge', "Someone beat A's challenge"), log(1, 'challenge', "Someone lost to A's challenge")])).toHaveLength(2);
  });
});
