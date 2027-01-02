import type { Account } from '../../api';
import type { Progress } from '../../app/useProgress';
import { guestBest } from '../../lib/guestRuns';
import KeyboardGuide from '../lessons/KeyboardGuide';
import LessonAction from '../lessons/LessonAction';
import FirstSteps from '../speed-test/FirstSteps';
import { FocusHint, FocusHud, FocusStats } from '../speed-test/FocusTest';
import RecentRuns from '../speed-test/RecentRuns';
import RunReplay from '../speed-test/RunReplay';
import TestSettings from '../speed-test/TestSettings';
import PracticeResults from './PracticeResults';
import TypingStage from './TypingStage';
import { isSameTest, recordsIn, wordGoal } from './settings';
import type { Practice } from './usePractice';
import { t } from '../../lib/i18n';

interface PracticePageProps {
  practice: Practice;
  user: Account | null;
  token: string;
  progress: Progress;
  sound: boolean;
  onSound: (on: boolean) => void;
}

/** The player's record in the test or lesson on screen, or 0. Quotes have none, as each is different. */
function personalBest({ isTest, settings, lesson, lessonProgress }: Practice, { stats }: Progress, signedIn: boolean) {
  if (!isTest) return signedIn ? lessonProgress.bests.get(lesson.id) ?? 0 : guestBest((run) => run.lessonId === lesson.id);
  if (settings.mode === 'quote') return 0;
  if (!signedIn) return guestBest((run) => isSameTest(run, settings));
  const target = settings.mode === 'time' ? settings.seconds : wordGoal(settings);
  return recordsIn(stats, settings.language).find((record) => record.mode === settings.mode && record.target === target)?.bestWpm ?? 0;
}

/** The speed test and the lessons: one typing area, with what each needs around it. */
export default function PracticePage({ practice, user, token, progress, sound, onSound }: PracticePageProps) {
  const { stats, sessions } = progress;
  const { isTest, isLearning, isComplete, isTimed, isRunning, settings, text, input, metrics, remainingSeconds, wordsDone, replay, focusText } = practice;
  const signedIn = Boolean(user);
  const isTimeTest = settings.mode === 'time';
  const best = personalBest(practice, progress, signedIn);
  const share = isTimed ? (settings.seconds - remainingSeconds) / settings.seconds : input.length / text.length;

  return (
    <>
      {isTest && !isComplete && <TestSettings settings={settings} onChange={practice.change} sound={sound} onSound={onSound} />}
      <section className={`practice-board practice-board-learning ${isTest ? 'practice-board-modes' : ''} ${isComplete ? 'practice-board-done' : ''}`} aria-label={t('Typing practice')}>
        {isTest && !isComplete && <FocusHud
          running={isRunning}
          big={isTimeTest ? remainingSeconds : wordsDone}
          unit={isTimeTest ? t('sec') : t('of {0} words', text.split(' ').length)}
          wpm={metrics.wpm}
          accuracy={metrics.accuracy}
          best={best}
        />}
        <TypingStage practice={practice} />
        {isLearning && !isComplete && <LessonAction practice={practice} best={best} />}
        {isTest && !isComplete && <FocusHint running={isRunning} hindi={settings.language === 'hindi'} wrongKeyboard={practice.wrongKeyboard} onNewText={() => { practice.startNewTest(); focusText(); }} onRestart={() => practice.reset()} />}
        <PracticeResults practice={practice} user={user} token={token} progress={progress} best={best} />
        <div className="board-progress"><span style={{ width: `${share * 100}%` }} /></div>
      </section>
      {isLearning && !isComplete && <KeyboardGuide character={text[input.length] ?? ''} showNumbers={/\d/.test(text)} lesson={practice.lesson} resting={!practice.hasStarted} />}
      {isTest && !isComplete && <FirstSteps stats={stats} signedIn={signedIn} onType={() => { focusText(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
      {isTest && !isComplete && <FocusStats stats={stats} signedIn={signedIn} mode={settings.mode} language={settings.language} target={isTimeTest ? settings.seconds : wordGoal(settings)} />}
      {!isLearning && (
        <div className="below">
          {isTest && !isComplete && replay && <RunReplay replay={replay} />}
          <RecentRuns sessions={sessions} signedIn={signedIn} />
        </div>
      )}
    </>
  );
}
