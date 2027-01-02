import { wordFor } from '../../lib/format';
import type { UserStats } from '../../api';
import { guestStreak, type GuestRun } from '../../lib/guestRuns';
import { buildAchievements } from '../../lib/progress';
import { PASSING_ACCURACY } from '../lessons/results';
import { t } from '../../lib/i18n';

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

const plural = (count: number, word: string) => `${count} ${wordFor(count, word)}`;

/** The three a new player starts with, in the order to try them. */
function firstBadges(facts: BadgeFacts): Array<NextBadge & { done: boolean }> {
  return [
    { id: 'first-run', done: facts.tests > 0, title: t('First badge: take a speed test'), why: t('Type the text above and see your speed.'), action: t('Start typing'), to: '/' },
    { id: 'lesson-first', done: facts.lessons > 0, title: t('Next badge: finish a lesson'), why: t('See which finger goes on each key. Get 90% right to pass.'), action: t('Start a lesson'), to: '/learn' },
    { id: 'race-win', done: facts.wins > 0, title: t('Next badge: win a race'), why: t('Cross the line first. If nobody is online, bots race you.'), action: t('Find a race'), to: '/game-zone' },
  ];
}

/** After the first three: the nearest badge of each kind. */
function laterBadges(facts: BadgeFacts, earned: Set<string>): NextBadge[] {
  const next = (badges: Array<[string, number]>) => badges.find(([id]) => !earned.has(id));
  const list: NextBadge[] = [];
  const speed = next([['wpm-10', 10], ['wpm-20', 20], ['wpm-30', 30], ['wpm-50', 50], ['wpm-70', 70], ['wpm-100', 100]]);
  if (speed) {
    const [id, target] = speed;
    list.push({ id, title: t('Next badge: type {0} wpm', target), why: t('Your best is {0} wpm, so {1} more to go.', facts.best, target - facts.best), action: t('Start typing'), to: '/', progress: { now: facts.best, target, from: t('{0} wpm', facts.best), goal: t('{0} wpm', target) } });
  }
  const lessons = next([['lessons-5', 5], ['lessons-25', 25]]);
  if (lessons) {
    const [id, target] = lessons;
    list.push({ id, title: t('Next badge: finish {0} lessons', target === 25 ? t('all 25') : target), why: t('{0} to go.', plural(target - facts.lessons, 'more lesson')), action: t('Next lesson'), to: '/learn', progress: { now: facts.lessons, target, from: t('{0} done', facts.lessons), goal: plural(target, 'lesson') } });
  }
  if (!earned.has('runs-50')) {
    list.push({ id: 'runs-50', title: t('Next badge: finish 50 runs'), why: t('{0} to go. Tests, lessons and races all count.', plural(50 - facts.runs, 'more run')), action: t('Start typing'), to: '/', progress: { now: facts.runs, target: 50, from: t('{0} done', facts.runs), goal: '50 runs' } });
  }
  const streak = next([['streak-3', 3], ['streak-7', 7]]);
  // Only while today still counts: once it is typed, all there is to do is wait for tomorrow.
  if (streak && facts.streak > 0 && !facts.typedToday) {
    const [id, target] = streak;
    list.push({ id, title: t('Next badge: type {0} days in a row', target), why: t('Type today to make it {0}.', facts.streak + 1), action: t('Start typing'), to: '/', progress: { now: facts.streak, target, from: plural(facts.streak, 'day'), goal: t('{0} days', target) } });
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
