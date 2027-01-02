import { useEffect, useRef, useState } from 'react';
import { getSessions, getStats, server, updateProfile, type SavedSession, type UserStats } from '../api';
import { goalJustReached, localDay } from '../lib/typingTime';

/** The player's recent runs and totals, kept up to date while the app is open. */
export function useProgress(token: string, isProgressPage: boolean) {
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [stats, setStats] = useState<UserStats | null>(null);
  // The last saved run was the one that reached today's typing goal.
  const [goalReached, setGoalReached] = useState(false);
  // A guest's runs are read from this browser while rendering. Counting up asks for one more render.
  const [guestSaves, setGuestSaves] = useState(0);
  const latestStats = useRef(stats);
  latestStats.current = stats;

  const loadSessions = () => getSessions(token).then(({ sessions: saved }) => setSessions(saved)).catch(() => undefined);
  const loadStats = () => getStats(token).then(({ stats: loaded }) => setStats(loaded)).catch(() => undefined);

  useEffect(() => {
    if (!token) {
      setSessions([]);
      return;
    }
    const stop = new AbortController();
    getSessions(token, stop.signal).then(({ sessions: saved }) => { if (!stop.signal.aborted) setSessions(saved); }).catch(() => { if (!stop.signal.aborted) setSessions([]); });
    return () => stop.abort();
  }, [token, isProgressPage]);

  useEffect(() => {
    if (!token) {
      setStats(null);
      return;
    }
    const stop = new AbortController();
    getStats(token, stop.signal).then(({ stats: loaded }) => { if (!stop.signal.aborted) setStats(loaded); }).catch(() => { if (!stop.signal.aborted) setStats(null); });
    return () => stop.abort();
  }, [token]);

  // A page left open overnight still shows yesterday as today, so look again when the player comes back.
  const statsDay = stats?.typingWeek?.[6]?.date;
  useEffect(() => {
    if (!token || !statsDay) return;
    const check = () => {
      if (document.visibilityState === 'visible' && localDay() !== statsDay) void loadStats();
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); };
  }, [token, statsDay]);

  // The server was down and is back: fill in what could not be loaded.
  useEffect(() => (token ? server.onBack(() => { void loadSessions(); void loadStats(); }) : undefined), [token]);

  const goalChoice = useRef<{ wanted: number; saving: Promise<boolean> | null }>({ wanted: 0, saving: null });
  /** True once it is saved. */
  async function changeDailyMinutes(dailyMinutes: number) {
    const show = (minutes: number) => setStats((current) => current && { ...current, dailyMinutes: minutes });
    show(dailyMinutes);
    const choice = goalChoice.current;
    choice.wanted = dailyMinutes;
    // While one choice is being saved, only the last of the next ones is kept. So the one on screen is always saved last.
    choice.saving ??= (async () => {
      let saved = stats?.dailyMinutes;
      try {
        while (choice.wanted !== saved) {
          const minutes = choice.wanted;
          await updateProfile(token, { dailyMinutes: minutes });
          saved = minutes;
        }
        return true;
      } catch {
        if (saved) show(saved);
        return false;
      } finally {
        choice.saving = null;
      }
    })();
    return choice.saving;
  }

  /** Loads the totals after a run was saved. Says whether that run reached today's goal, without showing it yet. */
  async function loadStatsAfterRun() {
    const { stats: loaded } = await getStats(token);
    const reached = goalJustReached(latestStats.current?.typingWeek, loaded.typingWeek, loaded.dailyMinutes);
    setStats(loaded);
    return { loaded, reached };
  }

  /** After a race, a daily challenge or a friend's challenge was saved. */
  function refresh() {
    if (!token) { noteGuestRun(); return; }
    setGoalReached(false);
    void loadSessions();
    loadStatsAfterRun().then(({ reached }) => setGoalReached(reached)).catch(() => undefined);
  }

  const noteGuestRun = () => setGuestSaves((count) => count + 1);
  const addSession = (session: SavedSession) => setSessions((current) => [session, ...current].slice(0, 10));

  return { sessions, stats, goalReached, guestSaves, setGoalReached, noteGuestRun, addSession, loadStatsAfterRun, changeDailyMinutes, refresh };
}
export type Progress = ReturnType<typeof useProgress>;
