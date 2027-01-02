import { useCallback, useEffect, useState } from 'react';
import { getProblems, getWaitingFriends, type Account, type UserStats } from '../api';
import { useVisibleInterval } from '../hooks/useVisibleInterval';
import { examInMenu, setExamInMenu } from './examMenu';
import { hasGrown, keepGrown, readGrown, setShowsAll, showsAll } from './menuGrowth';
import { isRankings, type PageName } from './studioRoute';

/** The last day the daily challenge was played. */
const DAILY_DONE_KEY = 'keyrush-daily-done';
/** When the latest problem the admin has looked at happened. */
const PROBLEMS_SEEN_KEY = 'keyrush-problems-seen';
const LOOK_EVERY_MS = 3 * 60_000;

/** How many people are waiting to be friends. */
function useWaitingFriends(token: string) {
  const [waiting, setWaiting] = useState(0);
  useEffect(() => { if (!token) setWaiting(0); }, [token]);
  useVisibleInterval((isStopped) => {
    getWaitingFriends(token).then((answer) => { if (!isStopped()) setWaiting(answer.waiting); }).catch(() => undefined);
  }, LOOK_EVERY_MS, Boolean(token), [token]);
  return [waiting, setWaiting] as const;
}

/** For the admin: whether something broke since the Problems tab was last open. */
function useNewProblem(token: string, isAdmin: boolean) {
  const [isNew, setIsNew] = useState(false);
  const active = Boolean(token) && isAdmin;
  useEffect(() => { if (!active) setIsNew(false); }, [active]);
  useVisibleInterval((isStopped) => {
    getProblems(token).then(({ errors }) => {
      if (!isStopped()) setIsNew(Boolean(errors[0]) && errors[0].lastAt > (localStorage.getItem(PROBLEMS_SEEN_KEY) ?? ''));
    }).catch(() => undefined);
  }, LOOK_EVERY_MS, active, [token]);
  const see = useCallback((latest: string) => {
    localStorage.setItem(PROBLEMS_SEEN_KEY, latest);
    setIsNew(false);
  }, []);
  return [isNew, see] as const;
}

interface MenuOptions {
  user: Account | null;
  token: string;
  stats: UserStats | null;
  page: PageName;
  guestRuns: number;
  playedDaily: boolean;
}

/** What the menus show. They start small and grow with the player. */
export function useMenu({ user, token, stats, page, guestRuns, playedDaily }: MenuOptions) {
  const [friendsWaiting, setFriendsWaiting] = useWaitingFriends(token);
  const [newProblem, seeProblems] = useNewProblem(token, Boolean(user?.isAdmin));

  const [exam, setExam] = useState(examInMenu);
  const [full, setFull] = useState(showsAll);
  const [rememberedGrown] = useState(readGrown);
  const grown = hasGrown({ signedIn: Boolean(user), stats, guestRuns, remembered: user ? rememberedGrown : readGrown() });
  // Only what is certain is remembered, not the guess made while the account loads.
  useEffect(() => { if (!user || stats) keepGrown(grown); }, [user, stats, grown]);
  // Someone who followed a link to one of these pages, or has a friend request, needs it in the menu too.
  const showRankings = grown || full || isRankings(page) || friendsWaiting > 0;
  const showProgress = grown || full || page === 'progress';

  const todayKey = new Date().toISOString().slice(0, 10);
  const dailyKnown = !user || stats !== null;
  const dailyPending = dailyKnown && !playedDaily;
  const dailyDone = dailyKnown && playedDaily;
  // A waiting challenge leads the menu. While the account loads, what this browser saw last today decides, so the menu does not jump.
  const dailyFirst = dailyKnown ? dailyPending : localStorage.getItem(DAILY_DONE_KEY) !== todayKey;
  useEffect(() => { if (dailyDone) localStorage.setItem(DAILY_DONE_KEY, todayKey); }, [dailyDone, todayKey]);

  return {
    friendsWaiting, setFriendsWaiting, newProblem, seeProblems,
    grown, full, exam, showRankings, showProgress, dailyPending, dailyDone, dailyFirst,
    setFull: (on: boolean) => { setFull(on); setShowsAll(on); },
    setExam: (on: boolean) => { setExam(on); setExamInMenu(on); },
  };
}
export type Menu = ReturnType<typeof useMenu>;
