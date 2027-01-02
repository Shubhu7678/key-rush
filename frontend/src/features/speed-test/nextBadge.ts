import type { UserStats } from '../../api';
import { guestStreak, type GuestRun } from '../../lib/guestRuns';
import { buildAchievements } from '../../lib/progress';
import { PASSING_ACCURACY } from '../lessons/results';

/** What a player has done, as far as badges go. The same for an account and for a guest. */
export interface BadgeFacts {
  tests: number;
  runs: number;
  best: number;
  lessons: number;
  races: number;
  wins: number;
  streak: number;
  longestStreak: number;
  typedToday: boolean;
}

export interface NextBadge {
  id: string;
  title: string;
  why: string;
  action: string;
  to: '/' | '/learn' | '/game-zone';
  /** How far along the badge is. The first three have no count of their own. */
  progress?: { now: number; target: number; from: string; goal: string };
}

export function factsFromStats(stats: UserStats): BadgeFacts {
  return {
    tests: stats.modeRecords.length,
    runs: stats.gamesPlayed,
    best: Math.round(stats.bestWpm),
    lessons: stats.lessonsCompleted,
    races: stats.raceStats?.races ?? 0,
    wins: stats.raceStats?.wins ?? 0,
    streak: stats.currentStreak,
    longestStreak: stats.longestStreak,
    typedToday: stats.todayRuns > 0,
  };
}

export function factsFromGuest(runs: GuestRun[], now = new Date()): BadgeFacts {
  const lesson = (run: GuestRun) => run.lessonId.startsWith('lesson-');
  const races = runs.filter((run) => run.mode === 'race');
  const streak = guestStreak(runs, now);
  return {
    tests: runs.filter((run) => run.mode !== 'race' && !lesson(run)).length,
    runs: runs.length,
    best: Math.round(runs.reduce((best, run) => Math.max(best, run.wpm), 0)),
    // The same rule as for an account: passed, and really typed.
    lessons: new Set(runs.filter((run) => lesson(run) && run.accuracy >= PASSING_ACCURACY && run.wpm >= 5).map((run) => run.lessonId)).size,
    races: races.length,
    wins: races.filter((run) => run.racePlace === 1).length,
    streak,
    longestStreak: streak,
    typedToday: runs.some((run) => new Date(run.playedAt).toDateString() === now.toDateString()),
  };
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** The three a new player starts with, in the order to try them. */
function firstBadges(facts: BadgeFacts): Array<NextBadge & { done: boolean }> {
  return [
    { id: 'first-run', done: facts.tests > 0, title: 'First badge: take a speed test', why: 'Type the text above and see your speed.', action: 'Start typing', to: '/' },
    { id: 'lesson-first', done: facts.lessons > 0, title: 'Next badge: finish a lesson', why: 'See which finger goes on each key. Get 90% right to pass.', action: 'Start a lesson', to: '/learn' },
    { id: 'race-win', done: facts.wins > 0, title: 'Next badge: win a race', why: 'Cross the line first. If nobody is online, bots race you.', action: 'Find a race', to: '/game-zone' },
  ];
}

/** After the first three: the nearest badge of each kind. */
function laterBadges(facts: BadgeFacts, earned: Set<string>): NextBadge[] {
  const next = (badges: Array<[string, number]>) => badges.find(([id]) => !earned.has(id));
  const list: NextBadge[] = [];
  const speed = next([['wpm-10', 10], ['wpm-20', 20], ['wpm-30', 30], ['wpm-50', 50], ['wpm-70', 70], ['wpm-100', 100]]);
  if (speed) {
    const [id, target] = speed;
    list.push({ id, title: `Next badge: type ${target} wpm`, why: `Your best is ${facts.best} wpm, so ${target - facts.best} more to go.`, action: 'Start typing', to: '/', progress: { now: facts.best, target, from: `${facts.best} wpm`, goal: `${target} wpm` } });
  }
  const lessons = next([['lessons-5', 5], ['lessons-25', 25]]);
  if (lessons) {
    const [id, target] = lessons;
    list.push({ id, title: `Next badge: finish ${target === 25 ? 'all 25' : target} lessons`, why: `${plural(target - facts.lessons, 'more lesson')} to go.`, action: 'Next lesson', to: '/learn', progress: { now: facts.lessons, target, from: `${facts.lessons} done`, goal: plural(target, 'lesson') } });
  }
  if (!earned.has('runs-50')) {
    list.push({ id: 'runs-50', title: 'Next badge: finish 50 runs', why: `${plural(50 - facts.runs, 'more run')} to go. Tests, lessons and races all count.`, action: 'Start typing', to: '/', progress: { now: facts.runs, target: 50, from: `${facts.runs} done`, goal: '50 runs' } });
  }
  const streak = next([['streak-3', 3], ['streak-7', 7]]);
  // Only while today still counts: once it is typed, all there is to do is wait for tomorrow.
  if (streak && facts.streak > 0 && !facts.typedToday) {
    const [id, target] = streak;
    list.push({ id, title: `Next badge: type ${target} days in a row`, why: `Type today to make it ${facts.streak + 1}.`, action: 'Start typing', to: '/', progress: { now: facts.streak, target, from: plural(facts.streak, 'day'), goal: `${target} days` } });
  }
  return list;
}

/** The one badge to aim for now, or null when there is nothing left to work on. `earned` holds badge ids. */
export function nextBadge(facts: BadgeFacts): { next: NextBadge | null; first: number | null; earned: string[] } {
  const starters = firstBadges(facts);
  const done = starters.filter((badge) => badge.done);
  const starter = starters.find((badge) => !badge.done);
  if (starter) return { next: starter, first: done.length, earned: done.map((badge) => badge.id) };

  const earned = buildAchievements({
    gamesPlayed: facts.runs, bestWpm: facts.best, longestStreak: facts.longestStreak, lessonsCompleted: facts.lessons, raceStats: { races: facts.races, wins: facts.wins },
  }).filter((item) => item.unlocked).map((item) => item.id);
  const share = (badge: NextBadge) => (badge.progress ? badge.progress.now / badge.progress.target : 0);
  const [next = null] = laterBadges(facts, new Set(earned)).sort((left, right) => share(right) - share(left));
  return { next, first: null, earned };
}
