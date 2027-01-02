import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createCertificate, RequestError, type Account } from '../../api';
import { ShareDialog } from '../../app/pages';
import type { Progress } from '../../app/useProgress';
import { fullLength } from '../../lib/format';
import { getGuestRuns } from '../../lib/guestRuns';
import { calculateKeyStats } from '../../lib/keyStats';
import LessonResults from '../lessons/LessonResults';
import { createChallengeLink } from '../race/challengeLink';
import { buildChallengeRun } from './recording';
import { isSameTest, wordGoal, type PracticeSettings } from './settings';
import type { Practice } from './usePractice';
import { t } from '../../lib/i18n';

/** Only these lengths have a leaderboard. */
const RANKED_SECONDS = [15, 30, 60];

const capitalized = (word: string) => `${word[0].toUpperCase()}${word.slice(1)}`;

/** Such as "15 seconds · Easy". */
function testName(settings: PracticeSettings) {
  const { mode, seconds, quoteLength, difficulty, language } = settings;
  const kind = mode === 'time' ? fullLength(seconds) : mode === 'words' ? t('{0} words', wordGoal(settings)) : t('{0} quote', t(capitalized(quoteLength)));
  return `${kind} · ${t(capitalized(difficulty))}${language === 'hindi' ? ` · ${t('Hindi')}` : ''}`;
}

/** The same test in the words of a challenge link. */
function shareLabel(settings: PracticeSettings) {
  const test = settings.language === 'hindi' ? t('Hindi test') : t('test');
  if (settings.mode === 'time') return t('{0} second {1}', settings.seconds, test);
  return settings.mode === 'words' ? t('{0} word {1}', wordGoal(settings), test) : t('Quote {0}', test);
}

interface PracticeResultsProps {
  practice: Practice;
  user: Account | null;
  token: string;
  progress: Progress;
  /** The player's record in this same test or lesson, or 0. */
  best: number;
}

/** The finished run, and the dialog to share it. */
export default function PracticeResults({ practice, user, token, progress, best }: PracticeResultsProps) {
  const navigate = useNavigate();
  const [recordGain, setRecordGain] = useState(0);
  const { stats, sessions, goalReached } = progress;
  const { isTest, isComplete, settings, lesson, text, input, metrics, certificateRun } = practice;
  const rankedSeconds = isTest && settings.language === 'english' && settings.mode === 'time' && RANKED_SECONDS.includes(settings.seconds) ? settings.seconds : undefined;
  const canReplay = isTest && metrics.typedCharacters > 0;

  /** Returns what went wrong. */
  function makeCertificate() {
    return createCertificate(token, certificateRun).then(
      ({ certificate }) => { navigate(`/certificate/${certificate.code}`); return ''; },
      (reason) => (reason instanceof RequestError ? reason.message : t('Could not reach KeyRush. Try again later.')),
    );
  }

  async function createShareLink() {
    const run = buildChallengeRun(text, input.length, practice.samples.current);
    if (!run) throw new Error('Run too short to race');
    return createChallengeLink(token, { name: user?.name, source: 'test', passage: run.passage, wpm: metrics.wpm, accuracy: metrics.accuracy, timeline: run.timeline });
  }

  const earlierRuns = () => (user ? sessions : [...getGuestRuns()].reverse());
  return (
    <>
      {isComplete && <LessonResults
        seconds={practice.elapsedSeconds}
        testName={isTest ? testName(settings) : undefined}
        timed={practice.isTimed}
        previousBest={best}
        lastWpm={earlierRuns().find((run) => (isTest ? isSameTest(run, settings) : run.lessonId === lesson.id))?.wpm ?? 0}
        totalXp={user && stats ? stats.totalXp : null}
        lesson={isTest ? null : lesson}
        metrics={metrics}
        keyStats={calculateKeyStats(text, input)}
        earnedXp={practice.earnedXp}
        timeNote={practice.runNote}
        goalReached={goalReached}
        saveMessage={practice.saveMessage}
        signedIn={Boolean(user)}
        rankedSeconds={rankedSeconds}
        onRetry={practice.tryAgain}
        onNext={isTest ? practice.startNewTest : practice.nextLesson}
        onSelectLesson={practice.selectLesson}
        onShare={canReplay ? (gain) => { setRecordGain(gain); practice.setSharing(true); } : undefined}
        replay={canReplay ? practice.replay : null}
        onCertificate={certificateRun ? makeCertificate : undefined}
      />}
      {practice.sharing && (
        <ShareDialog
          name={user?.name ?? 'A KeyRush typist'}
          country={user?.country ?? null}
          wpm={metrics.wpm}
          accuracy={metrics.accuracy}
          label={shareLabel(settings)}
          token={token}
          rankedSeconds={rankedSeconds}
          recordGain={recordGain}
          hindi={settings.language === 'hindi'}
          createLink={createShareLink}
          onClose={() => practice.setSharing(false)}
        />
      )}
    </>
  );
}
