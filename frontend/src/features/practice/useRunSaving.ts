import { useEffect, useMemo, useRef, useState } from 'react';
import type { PracticeResult } from '../../api';
import type { Progress } from '../../app/useProgress';
import { addGuestRun, getGuestRuns } from '../../lib/guestRuns';
import { loadReplay, saveReplay, type Replay } from '../../lib/replay';
import { DEFAULT_GOAL_MINUTES, GOAL_DONE, goalJustReached, guestWeek, timeNote } from '../../lib/typingTime';
import { KEPT, KEPT_ADDED, notSavedNote, saveRun, useKeptRuns } from '../../lib/unsavedRuns';
import { t } from '../../lib/i18n';

interface RunSavingOptions {
  token: string;
  /** Whose replay this is: an account, or 'guest'. */
  owner: string;
  progress: Progress;
  isComplete: boolean;
  /** The finished run, or null when nothing was typed. Asked for once per run. */
  readRun: () => { record: PracticeResult; replay: Replay | null } | null;
}

/** A timed English speed test this long and this accurate can become a certificate. */
const earnsCertificate = ({ lessonId, language, mode, timeLimitSeconds, accuracy }: PracticeResult) => language !== 'hindi' && lessonId === 'sentence-mode' && mode === 'time' && timeLimitSeconds >= 60 && accuracy >= 90;

/** Saves each finished run once, and holds what the results say about it. */
export function useRunSaving({ token, owner, progress, isComplete, readRun }: RunSavingOptions) {
  // Today's typing time after the run on screen. Empty until that run is counted.
  const [runNote, setRunNote] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [earnedXp, setEarnedXp] = useState<number | null>(null);
  // The saved run on screen, when it is good enough for a certificate.
  const [certificateRun, setCertificateRun] = useState('');
  const [replaySaves, setReplaySaves] = useState(0);
  const replay = useMemo(() => loadReplay(owner), [owner, replaySaves]);
  const didSave = useRef(false);
  const runCount = useRef(0);

  useEffect(() => {
    if (!isComplete || didSave.current) return;
    const run = readRun();
    if (!run) return;
    didSave.current = true;
    const { record } = run;
    if (run.replay) {
      saveReplay(owner, run.replay);
      setReplaySaves((count) => count + 1);
    }
    if (!token) {
      const weekBefore = guestWeek(getGuestRuns());
      addGuestRun(record);
      const week = guestWeek(getGuestRuns());
      const reached = goalJustReached(weekBefore, week, DEFAULT_GOAL_MINUTES);
      progress.setGoalReached(reached);
      setRunNote(reached ? GOAL_DONE : timeNote(week, DEFAULT_GOAL_MINUTES));
      progress.noteGuestRun();
      return;
    }
    setSaveMessage(t('Saving result…'));
    // A slow answer must not land on the next run.
    const thisRun = runCount.current;
    const isStillShown = () => runCount.current === thisRun;
    saveRun(token, record).then(({ session }) => {
      progress.addSession(session);
      setEarnedXp(session.xpEarned ?? 0);
      if (earnsCertificate(record) && isStillShown()) setCertificateRun(session._id);
      progress.loadStatsAfterRun().then(({ loaded, reached }) => {
        if (!isStillShown()) return;
        progress.setGoalReached(reached);
        setRunNote(reached ? GOAL_DONE : timeNote(loaded.typingWeek ?? [], loaded.dailyMinutes, loaded.bestDay));
      }).catch(() => undefined);
      setSaveMessage(t('Result saved to your practice history.'));
    }).catch((reason) => {
      if (!isStillShown()) return;
      setSaveMessage('');
      setRunNote(notSavedNote(reason));
    });
  }, [isComplete, token]);

  // Runs that could not be saved when they were typed, and have arrived now.
  useKeptRuns(token, () => {
    setRunNote((note) => (note === KEPT ? KEPT_ADDED : note));
    progress.refresh();
  });

  /** Clears everything about the last run, for the next one. */
  function startNext() {
    setSaveMessage('');
    setEarnedXp(null);
    setCertificateRun('');
    setRunNote('');
    progress.setGoalReached(false);
    runCount.current += 1;
    didSave.current = false;
  }

  return { runNote, saveMessage, earnedXp, certificateRun, replay, startNext };
}
