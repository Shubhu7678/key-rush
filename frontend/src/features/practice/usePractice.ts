import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Account, PracticeResult } from '../../api';
import type { PageName } from '../../app/studioRoute';
import type { Progress } from '../../app/useProgress';
import { useBusy } from '../../lib/busy';
import { hasHindi, keepLanguage, readTyped, savedLanguage } from '../../lib/hindi';
import { calculateKeyStats } from '../../lib/keyStats';
import { calculateMetrics } from '../../lib/metrics';
import { addKey, consistency, perSecond, rawSpeed, type KeyEvent } from '../../lib/replay';
import { keySound } from '../../lib/sound';
import { readLessonProgress } from '../lessons/lessonProgress';
import { lessons } from '../lessons/lessons';
import { addSample, type Sample } from './recording';
import { START_SETTINGS, wordGoal, type PracticeSettings } from './settings';
import { usePracticeKeys } from './usePracticeKeys';
import { usePracticeText } from './usePracticeText';
import { useRunSaving } from './useRunSaving';
import { useTypingWindow } from './useTypingWindow';

const NEXT_LESSON_KEY = 'keyrush-next-lesson';

interface PracticeOptions {
  user: Account | null;
  token: string;
  page: PageName;
  progress: Progress;
  onPanelClose: () => void;
}

interface ResetOptions { lessonId?: string; focus?: boolean; closePanel?: boolean; /** Keeps the text on screen, to try it again. */ sameText?: boolean }

/** One typing run after another, for the speed test and the lessons: the text, the clock, the keys and the result. */
export function usePractice({ user, token, page, progress, onPanelClose }: PracticeOptions) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { stats } = progress;
  const isTest = page === 'test';
  const isLearning = page === 'learn';

  // Signed in, start from the lesson this device last knew was next, so the page doesn't open on one and switch.
  const [lessonId, setLessonId] = useState(() => ((token && lessons.find((item) => item.id === localStorage.getItem(NEXT_LESSON_KEY))) || lessons[0]).id);
  const lesson = lessons.find((item) => item.id === lessonId) ?? lessons[0];
  const lessonProgress = readLessonProgress(stats);
  const [openStage, setOpenStage] = useState<string | null>(null); // null: the stage of the lesson on screen

  const [settings, setSettings] = useState<PracticeSettings>(() => ({ ...START_SETTINGS, language: savedLanguage() }));
  // Letters of the wrong keyboard were typed at the start of a Hindi test.
  const [wrongKeyboard, setWrongKeyboard] = useState(false);
  const [input, setInput] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [countdownEndsAt, setCountdownEndsAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [isFocused, setIsFocused] = useState(false);
  const [sharing, setSharing] = useState(false);
  const textInput = useRef<HTMLTextAreaElement>(null);
  // Keystroke timing for the current run, so it can be sent to a friend as a ghost-car challenge.
  const samples = useRef<Sample[]>([]);
  // What was typed and when, so the latest speed test can be played back.
  const keys = useRef<KeyEvent[]>([]);

  const isComplete = finishedAt !== null;
  const isTimed = isTest ? settings.mode === 'time' : isLearning && settings.lessonMode === 'time';
  const elapsedSeconds = startedAt === null ? 0 : Math.max(0, Math.floor(((finishedAt ?? now) - startedAt) / 1000));
  const remainingSeconds = isTimed ? Math.max(0, settings.seconds - elapsedSeconds) : elapsedSeconds;
  const countdownSeconds = countdownEndsAt === null ? null : Math.max(0, Math.ceil((countdownEndsAt - now) / 1000));
  const { text, sentence, dealSentences, dealLesson } = usePracticeText({ isTest, settings, lesson, typed: input.length, started: startedAt !== null, isComplete });
  const metrics = calculateMetrics(text, input, elapsedSeconds);
  const wordsDone = input.split(' ').length - 1;

  const focusText = () => textInput.current?.focus({ preventScroll: true });

  // Learn to type opens on the first lesson still to do, once per visit and never over a lesson already under way.
  const didOpenNextLesson = useRef(false);
  useLayoutEffect(() => {
    if (!user) didOpenNextLesson.current = false;
    if (!user || !stats || didOpenNextLesson.current) return;
    didOpenNextLesson.current = true;
    const { done, next } = lessonProgress;
    if (done.size === lessons.length || next.id === lessonId) return;
    if (isLearning && (startedAt !== null || countdownEndsAt !== null)) return;
    setLessonId(next.id);
    dealLesson(next);
  }, [user, stats]);
  useEffect(() => { if (user && stats) localStorage.setItem(NEXT_LESSON_KEY, lessonProgress.next.id); }, [user, stats]);

  const typingWindow = useTypingWindow();

  useEffect(() => {
    if ((!startedAt && countdownEndsAt === null) || finishedAt) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (countdownEndsAt !== null && time >= countdownEndsAt) {
        setStartedAt(countdownEndsAt);
        setCountdownEndsAt(null);
      } else if (startedAt !== null && isTimed && time - startedAt >= settings.seconds * 1000) {
        setFinishedAt(startedAt + settings.seconds * 1000);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [startedAt, countdownEndsAt, finishedAt, settings.seconds, isTimed]);

  useEffect(() => {
    if ((isTest || isLearning) && startedAt !== null) focusText();
  }, [isTest, isLearning, startedAt]);

  const { startNext, ...result } = useRunSaving({ token, owner: user?.id ?? 'guest', progress, isComplete, readRun });

  /** The run that just finished, as it is saved. Nothing typed (the clock just ran out) is not a run worth saving. */
  function readRun() {
    if (metrics.typedCharacters === 0) return null;
    const { mode, lessonMode } = settings;
    const record: PracticeResult = {
      lessonId: isTest ? 'sentence-mode' : lesson.id,
      ...(isTest && settings.language === 'hindi' ? { language: 'hindi' as const } : {}),
      sentence: isTest ? sentence : '',
      mode: isTest ? mode : lessonMode,
      difficulty: isTest ? settings.difficulty : 'easy',
      timeLimitSeconds: isTimed ? settings.seconds : 0,
      wordCount: isTest && mode === 'words' ? wordGoal(settings) : !isTest && lessonMode === 'words' ? settings.lessonWords : 0,
      quoteLength: isTest && mode === 'quote' ? settings.quoteLength : 'short',
      includePunctuation: isTest && settings.punctuation,
      includeNumbers: isTest && settings.numbers,
      wpm: metrics.wpm,
      accuracy: metrics.accuracy,
      mistakes: metrics.mistakes,
      durationSeconds: elapsedSeconds,
      keyStats: calculateKeyStats(text, input),
    };
    if (!isTest || startedAt === null || finishedAt === null || finishedAt <= startedAt) return { record, replay: null };
    // A little past the cursor is all the playback ever shows.
    const replay = { text: text.slice(0, input.length + 120), keys: keys.current, seconds: (finishedAt - startedAt) / 1000, playedAt: new Date(finishedAt).toISOString() };
    // Raw counts every key, so it is never below the speed itself.
    record.rawWpm = Math.max(metrics.wpm, rawSpeed({ keys: replay.keys, seconds: elapsedSeconds }));
    record.consistency = consistency(perSecond(replay)) ?? undefined;
    return { record, replay };
  }

  // Each page owns its own run: leaving the lessons or the speed test must not carry typed text,
  // a running timer or a started countdown over to the other page.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    reset({ focus: false, closePanel: false });
  }, [pathname]);

  function reset({ lessonId: nextLessonId = lessonId, focus = true, closePanel = true, sameText = false }: ResetOptions = {}) {
    samples.current = [];
    keys.current = [];
    setSharing(false);
    // A run that was started counts as seen, so the next one gets new text.
    if (startedAt !== null && !sameText) dealSentences();
    setLessonId(nextLessonId);
    setInput('');
    setWrongKeyboard(false);
    setStartedAt(null);
    setCountdownEndsAt(null);
    setFinishedAt(null);
    setNow(Date.now());
    startNext();
    if (closePanel) onPanelClose();
    if (focus) window.setTimeout(focusText, 0);
  }

  /** "Try again" on the results: the same text once more. */
  const tryAgain = () => reset({ sameText: true });

  /** Another test, or another run of this lesson, with new settings. */
  function change(changes: Partial<PracticeSettings>) {
    if (changes.language) keepLanguage(changes.language);
    setSettings((current) => ({ ...current, ...changes }));
    reset({ focus: false, closePanel: false });
  }
  /** Settings for a run that has not been opened yet. */
  const prepare = (changes: Partial<PracticeSettings>) => setSettings((current) => ({ ...current, ...changes }));

  /** Starts the countdown to a lesson. */
  function startCountdown() {
    const time = Date.now();
    reset({ focus: false, closePanel: false });
    setNow(time);
    setCountdownEndsAt(time + 3000);
  }

  /** A new text for the speed test. */
  function startNewTest() {
    if (startedAt === null) dealSentences();
    reset({ focus: false, closePanel: false });
  }

  /** A new text for the same lesson. */
  function startNewLessonText() {
    dealLesson(lesson, text);
    reset({ focus: false, closePanel: false });
  }

  function selectLesson(nextLessonId: string) {
    if (page === 'progress' || isTest) navigate('/learn');
    const next = lessons.find((item) => item.id === nextLessonId);
    if (next) {
      didOpenNextLesson.current = true;
      setOpenStage(next.group);
      dealLesson(next, text);
    }
    reset({ lessonId: nextLessonId });
  }

  function nextLesson() {
    const index = lessons.findIndex((item) => item.id === lessonId);
    selectLesson(lessons[(index + 1) % lessons.length].id);
  }

  function handleTyping(event: FormEvent<HTMLTextAreaElement>) {
    if (isWaiting) return;
    const next = readTyped(text, event.currentTarget.value).slice(0, text.length);
    // The clock waits until the Hindi keyboard is on. Some keyboards compose Hindi out of English letters, and those go on.
    if (startedAt === null && hasHindi(text) && /[a-z]/i.test(next) && !(event.nativeEvent as InputEvent).isComposing) {
      setWrongKeyboard(true);
      return;
    }
    setWrongKeyboard(false);
    setInput(next);
    const typedAt = Date.now();
    if (next.length > 0 && startedAt === null) setStartedAt(typedAt);
    addSample(samples.current, typedAt - (startedAt ?? typedAt), next.length);
    addKey(keys.current, typedAt - (startedAt ?? typedAt), input, next);
    keySound(text, input, next);
    if (!isTimed && next.length >= text.length) setFinishedAt(Date.now());
  }

  // Lessons wait for Start, so nobody is timed before their fingers are in place.
  // The speed test starts its clock on the first keystroke.
  const isWaiting = isLearning && startedAt === null;
  useBusy((isTest || isLearning) && (startedAt !== null || countdownEndsAt !== null) && !isComplete ? 'test' : null);

  const handleTypingKey = usePracticeKeys({
    isTest, isLearning, isComplete, sharing, textInput, focusText,
    hasStarted: startedAt !== null,
    isCountingDown: countdownEndsAt !== null,
    onStart: startCountdown,
    onNewTest: startNewTest,
    onRestart: () => reset({ focus: false, closePanel: false }),
    onTryAgain: tryAgain,
    onNext: isTest ? startNewTest : nextLesson,
  });

  return {
    isTest, isLearning, settings, change, prepare,
    lesson, lessonProgress, openStage, setOpenStage, selectLesson, nextLesson,
    text, input, textInput, typingWindow, handleTyping, handleTypingKey, wrongKeyboard, isFocused, setIsFocused, focusText,
    hasStarted: startedAt !== null, isWaiting, isComplete, isTimed, isRunning: isTest && startedAt !== null && !isComplete,
    elapsedSeconds, remainingSeconds, countdownSeconds, wordsDone, metrics, samples,
    ...result, sharing, setSharing,
    reset, tryAgain, startCountdown, startNewTest, startNewLessonText,
  };
}
export type Practice = ReturnType<typeof usePractice>;
