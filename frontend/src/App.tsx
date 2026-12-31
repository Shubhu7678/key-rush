import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react';
import { DailyIcon, RaceIcon, SpeedIcon, LeagueIcon, LeaderboardIcon, LearnIcon, ProgressIcon, DashboardIcon } from './NavIcons';
import Logo from './Logo';
import { Link, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BarChart3, BookOpen, Check, ChevronDown, ChevronsUpDown, Clock3, Eye, EyeOff, Flame, ListOrdered, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Play, RotateCcw, Shuffle, Sun, Trophy, Type, UserRound, X } from 'lucide-react';
import {
  RequestError,
  getCurrentAccount,
  getSessions,
  getAuthOptions,
  getStats,
  saveSession,
  signIn,
  signInWithGoogle,
  signUp,
  type Account,
  type SavedSession,
  type UserStats,
  updateCountry,
  type PracticeResult,
  updateProfile,
  createChallenge,
} from './api';
import { buildLessonPracticeText, lessons, stages } from './lessons';
import { buildActivityGrid, buildModeRecords, calculateKeyStats, recommendLessonForKey } from './keyStats';
import { calculateMetrics } from './metrics';
import { buildPracticeText, type QuoteLength, type TypingMode } from './practiceText';
import { advanceDeck, createSentenceDeck, saveSentenceDeck, sentencesFor } from './sentences';
import GameZone from './GameZone';
import AdminPage from './AdminPage';
import { dismissBoot } from './boot';
import DailyPage from './DailyPage';
import MobileNav from './MobileNav';
import LeaguePage from './LeaguePage';
import StartTest, { STARTED_KEY } from './StartTest';
import FirstSteps from './FirstSteps';
import { addGuestRun, getGuestRuns, guestBest, importGuestRuns, guestStreak, guestSummary } from './guestRuns';
import { KeepProgress, TypingLine } from './AuthArt';
import { LoadingScreen } from './Loading';
import RaceInvites from './RaceInvites';
import { useBusy } from './busy';
import OnlineMenu from './OnlineMenu';
import { usePresence } from './usePresence';
import ChallengePage from './ChallengePage';
import LeaderboardPage from './LeaderboardPage';
import PublicProfilePage from './PublicProfilePage';
import ShareDialog from './ShareDialog';
import { addSample, buildChallengeRun, type Sample } from './recording';
import { keySound, setSound, soundOn } from './sound';
import { levelInfo } from './progress';
import { MatchList, winRate } from './RaceRecord';
import SignupCode, { getWaitingSignup, keepWaitingSignup, type WaitingSignup } from './SignupCode';
import { ForgotPage, ResetPage } from './PasswordReset';
import DailyTime from './DailyTime';
import { DEFAULT_GOAL_MINUTES, guestWeek, localDay, shortTime, timeNote } from './typingTime';
import { Achievements, PersonalBests, ProfileHero, Rankings, SpeedChart, SpeedGoal } from './ProgressExtras';
import { detectCountry } from './countries';
import KeyboardGuide, { KeyInstruction } from './KeyboardGuide';
import LessonResults from './LessonResults';
import RecentRuns from './RecentRuns';
import RunReplay from './RunReplay';
import { addKey, loadReplay, saveReplay, type KeyEvent } from './replay';
import { FocusHint, FocusHud, FocusStats } from './FocusTest';

type Theme = 'light' | 'dark';
type AuthResult = { token: string; user: Account };

function getTypingLineOffset(windowElement: HTMLDivElement | null, copyElement: HTMLDivElement | null) {
  const currentCharacter = copyElement?.querySelector('.character-current') ?? copyElement?.lastElementChild;
  if (!windowElement || !copyElement || !currentCharacter) return 0;

  const lineHeight = Number.parseFloat(getComputedStyle(copyElement).lineHeight);
  if (!Number.isFinite(lineHeight) || lineHeight <= 0) return 0;

  const currentLine = Math.round(
    (currentCharacter.getBoundingClientRect().top - copyElement.getBoundingClientRect().top) / lineHeight,
  );
  // Scroll before the reader runs out of text: the cursor stays on the second line (the first in a
  // two-line box), so there is always a line ahead that they have already seen.
  const linesShown = Math.round(windowElement.clientHeight / lineHeight);
  return Math.max(0, currentLine - (linesShown >= 3 ? 1 : 0)) * lineHeight;
}

const NEXT_LESSON_KEY = 'keyrush-next-lesson';

export default function App() {
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem('keyrush-theme-v2') === 'light' ? 'light' : 'dark',
  );
  const [token, setToken] = useState(() => localStorage.getItem('keyrush-token') ?? '');
  const [user, setUser] = useState<Account | null>(null);
  const [checkingAccount, setCheckingAccount] = useState(Boolean(token));
  const online = usePresence(token);
  useEffect(() => {
    if (!checkingAccount) dismissBoot();
  }, [checkingAccount]);
  const navigate = useNavigate();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('keyrush-theme-v2', theme);
  }, [theme]);

  useEffect(() => {
    if (!token) {
      setCheckingAccount(false);
      return;
    }
    let stopped = false;
    let timer: number | undefined;
    const check = async (attempt: number) => {
      try {
        const { user: account } = await getCurrentAccount(token);
        if (stopped) return;
        await importGuestRuns(token);
        if (stopped) return;
        setUser(account);
        setCheckingAccount(false);
        // Accounts start without a country; fill it in from the browser so country rankings work straight away.
        const detected = account.country ? null : detectCountry();
        if (detected) updateCountry(token, detected).then(({ user: updated }) => { if (!stopped) setUser(updated); }).catch(() => undefined);
      } catch (reason) {
        if (stopped) return;
        // Only the server saying this sign-in is no good ends it. A server that is restarting or busy is asked again.
        if (reason instanceof RequestError && (reason.status === 401 || reason.status === 404)) {
          if (localStorage.getItem('keyrush-token') === token) localStorage.removeItem('keyrush-token');
          setToken('');
          setUser(null);
          setCheckingAccount(false);
          return;
        }
        if (attempt >= 3) setCheckingAccount(false);
        timer = window.setTimeout(() => void check(attempt + 1), Math.min(10_000, 1000 * 2 ** attempt));
      }
    };
    void check(0);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [token]);

  async function completeSignIn(result: AuthResult) {
    await importGuestRuns(result.token);
    localStorage.setItem('keyrush-token', result.token);
    // Someone with an account is past the first-visit page, also when they came straight to sign in.
    localStorage.setItem(STARTED_KEY, '1');
    setToken(result.token);
    setUser(result.user);
    navigate('/');
  }

  function changeCountry(country: string) {
    if (!token) return;
    updateCountry(token, country).then(({ user: updated }) => setUser(updated)).catch(() => undefined);
  }

  async function changeUsername(username: string) {
    if (!token) return 'Sign in first.';
    try {
      const { user: updated } = await updateProfile(token, { username });
      setUser(updated);
      return null;
    } catch (reason) {
      return reason instanceof Error ? reason.message : 'Could not change your username.';
    }
  }

  function signOut() {
    localStorage.removeItem('keyrush-token');
    setToken('');
    setUser(null);
  }

  function toggleTheme() {
    setTheme((current) => current === 'light' ? 'dark' : 'light');
  }

  const { pathname } = useLocation();
  // Only the bare home page: challenge, profile and leaderboard links open what they point to.
  const isFirstVisit = pathname === '/' && !token && !localStorage.getItem(STARTED_KEY) && !getGuestRuns().length;
  useEffect(() => {
    if (pathname === '/start') localStorage.setItem(STARTED_KEY, '1');
  }, [pathname]);
  useEffect(() => {
    if (isFirstVisit) navigate('/start', { replace: true });
  }, [isFirstVisit, navigate]);

  const routes = (
    <Routes>
      <Route path="/start" element={checkingAccount ? <LoadingScreen /> : <StartTest user={user} token={token} />} />
      <Route
        path="/login"
        element={<AuthPage mode="login" theme={theme} onToggleTheme={toggleTheme} onAuth={completeSignIn} />}
      />
      <Route path="/forgot" element={<ForgotPage />} />
      <Route path="/reset" element={<ResetPage onAuth={completeSignIn} />} />
      <Route
        path="/signup"
        element={<AuthPage mode="signup" theme={theme} onToggleTheme={toggleTheme} onAuth={completeSignIn} />}
      />
      <Route
        path="*"
        element={checkingAccount ? <LoadingScreen /> : (
          <PracticeApp user={user} token={token} online={online} onSignOut={signOut} onCountryChange={changeCountry} onUsernameChange={changeUsername} theme={theme} onToggleTheme={toggleTheme} />
        )}
      />
    </Routes>
  );
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const page = <RaceInvites token={user ? token : ''} online={online}>{routes}</RaceInvites>;
  return googleClientId
    ? <GoogleOAuthProvider clientId={googleClientId}>{page}</GoogleOAuthProvider>
    : page;
}

interface AuthPageProps {
  mode: 'login' | 'signup';
  theme: Theme;
  onToggleTheme: () => void;
  onAuth: (result: AuthResult) => void;
}

function AuthPage({ mode, theme, onToggleTheme, onAuth }: AuthPageProps) {
  const isSignup = mode === 'signup';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const location = useLocation();
  const [waiting, setWaiting] = useState<WaitingSignup | null>(getWaitingSignup);
  const [canReset, setCanReset] = useState(false);
  useEffect(() => {
    if (isSignup) { setCanReset(false); return; }
    let cancelled = false;
    getAuthOptions().then(({ passwordReset }) => { if (!cancelled) setCanReset(passwordReset); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [isSignup]);
  // Read once: signing up moves these runs into the account while this page is still showing.
  const [saved] = useState(() => guestSummary());
  const keep = isSignup ? saved : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = isSignup
        ? await signUp(name, email, password)
        : await signIn(email, password);
      if ('signupId' in result) {
        const signup = { signupId: result.signupId, email: email.trim() };
        keepWaitingSignup(signup);
        setWaiting(signup);
      } else onAuth(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function submitGoogleCredential(credential?: string) {
    if (!credential) {
      setError('Google did not return a sign-in credential. Please try again.');
      return;
    }
    setGoogleLoading(true);
    setError('');
    try {
      onAuth(await signInWithGoogle(credential));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Google sign-in failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="auth-layout">
      <aside className="auth-art">
        <div className="auth-art-top">
          <Link className="brand brand-light" to="/" aria-label="KeyRush home">
            <span className="brand-mark"><Logo size={40} /></span>
            <span>KeyRush<span className="brand-period">.</span></span>
          </Link>
        </div>
        <div className="auth-art-copy">{keep ? <KeepProgress summary={keep} /> : <TypingLine />}</div>
      </aside>

      <main className="auth-main">
        <div className="auth-main-top">
          <Link className="auth-back" to="/"><ArrowLeft size={16} /> Back to practice</Link>
          <div className="appearance-controls">
            <button className="icon-button theme-switch" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} title="Change appearance">
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
          </div>
        </div>
        <div className="auth-form-wrap">
          <div className="auth-mark" aria-hidden="true"><Logo size={40} /></div>
          {isSignup && waiting ? <SignupCode key={waiting.signupId} signup={waiting} onAuth={onAuth} onBack={() => setWaiting(null)} /> : <>
          <h1 className="auth-title">{isSignup ? 'Create your account' : 'Welcome back'}</h1>
          <p className="auth-subtitle">{keep ? `Free, and your ${keep.tests === 1 ? 'test comes' : `${keep.tests} tests come`} with you.` : isSignup ? 'Free. It takes less than a minute.' : 'Sign in to continue where you left off.'}</p>
          {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
            <>
              <div className={`google-signin ${googleLoading ? 'google-signin-loading' : ''}`}>
                <GoogleLogin
                  onSuccess={({ credential }) => void submitGoogleCredential(credential)}
                  onError={() => setError('Google sign-in could not be completed. Please try again.')}
                  text="continue_with"
                  theme={theme === 'dark' ? 'filled_black' : 'outline'}
                  shape="rectangular"
                  logo_alignment="center"
                  size="large"
                  width={Math.min(380, window.innerWidth - 48)}
                />
              </div>
              <div className="auth-divider"><span>or use email</span></div>
            </>
          )}
          <form className="auth-form" onSubmit={submit}>
            {isSignup && (
              <label className="field-label">
                Your name
                <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="What should we call you?" required minLength={2} maxLength={60} />
              </label>
            )}
            <label className="field-label">
              Email address
              <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required />
            </label>
            <div className="field-label">
              <span className="auth-label-row">
                <label htmlFor="auth-password">Password</label>
                {canReset && <Link to="/forgot" state={{ email }}>Forgot password?</Link>}
              </span>
              <span className="password-field">
                <input id="auth-password" type={showPassword ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={isSignup ? 'At least 8 characters' : 'Your password'} required minLength={isSignup ? 8 : undefined} />
                <button type="button" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="primary-button auth-submit" type="submit" disabled={loading}>
              {loading ? 'One moment…' : keep ? 'Save my progress' : isSignup ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <p className="auth-switch">
            {isSignup ? 'Already have an account?' : 'New to KeyRush?'}{' '}
            <Link to={isSignup ? '/login' : '/signup'} state={location.state}>{isSignup ? 'Sign in' : 'Create an account'}</Link>
          </p>
          </>}
        </div>
      </main>
    </div>
  );
}

interface PracticeAppProps {
  user: Account | null;
  token: string;
  online: number | null;
  onSignOut: () => void;
  onCountryChange: (country: string) => void;
  onUsernameChange: (username: string) => Promise<string | null>;
  theme: Theme;
  onToggleTheme: () => void;
}

function PracticeApp({ user, token, online, onSignOut, onCountryChange, onUsernameChange, theme, onToggleTheme }: PracticeAppProps) {
  const location = useLocation();
  const navigate = useNavigate();
  // Signed in, start from the lesson this device last knew was next, so the page doesn't open on one and switch.
  const [firstLesson] = useState(() => (token && lessons.find((item) => item.id === localStorage.getItem(NEXT_LESSON_KEY))) || lessons[0]);
  const [selectedId, setSelectedId] = useState(firstLesson.id);
  // Each new page fades up. Restarted by hand, because keying the element would remount the page.
  const pageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    pageRef.current?.animate?.([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 280, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }, [location.pathname]);
  const [typingMode, setTypingMode] = useState<TypingMode>('time');
  const [beginnerPracticeMode, setBeginnerPracticeMode] = useState<'lesson' | 'time' | 'words'>('time');
  const [beginnerWordCount, setBeginnerWordCount] = useState<10 | 50 | 100>(10);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [timeLimitSeconds, setTimeLimitSeconds] = useState<10 | 15 | 30 | 60 | 120>(30);
  const [wordPreset, setWordPreset] = useState('25');
  const [customWordCount, setCustomWordCount] = useState('25');
  const [quoteLength, setQuoteLength] = useState<QuoteLength>('short');
  const [sentenceDeck, setSentenceDeck] = useState(createSentenceDeck);
  const [lessonPrompt, setLessonPrompt] = useState(() => buildLessonPracticeText(firstLesson));
  const [includePunctuation, setIncludePunctuation] = useState(false);
  const [includeNumbers, setIncludeNumbers] = useState(false);
  const [input, setInput] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [countdownEndsAt, setCountdownEndsAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(() => localStorage.getItem('keyrush-nav-collapsed') === '1');
  useEffect(() => { localStorage.setItem('keyrush-nav-collapsed', navCollapsed ? '1' : '0'); }, [navCollapsed]);
  const [isFocused, setIsFocused] = useState(false);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [guestSaves, setGuestSaves] = useState(0);
  const [stats, setStats] = useState<UserStats | null>(null);
  // Today's typing time after the run on screen. Empty until that run is counted.
  const [runTimeNote, setRunTimeNote] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [earnedXp, setEarnedXp] = useState<number | null>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const typingWindow = useRef<HTMLDivElement>(null);
  const typingCopy = useRef<HTMLDivElement>(null);
  const [typingLineOffset, setTypingLineOffset] = useState(0);
  const didSave = useRef(false);
  const runCount = useRef(0);
  // Keystroke timing for the current run, so it can be sent to a friend as a ghost-car challenge.
  const runSamples = useRef<Sample[]>([]);
  const [sharingRun, setSharingRun] = useState(false);
  const [sounds, setSounds] = useState(soundOn);
  // What was typed and when, so the latest speed test can be played back.
  const runKeys = useRef<KeyEvent[]>([]);
  const [replaySaves, setReplaySaves] = useState(0);
  const replayOwner = user?.id ?? 'guest';
  const replay = useMemo(() => loadReplay(replayOwner), [replayOwner, replaySaves]);
  const lesson = lessons.find((item) => item.id === selectedId) ?? lessons[0];
  const isStatsPage = location.pathname === '/stats';
  const isLearningPage = location.pathname === '/learn';
  const isGameZone = location.pathname === '/game-zone';
  const isLeaderboardPage = location.pathname === '/leaderboard';
  const profileUsername = location.pathname.match(/^\/u\/([^/]+)/)?.[1] ?? null;
  const challengeCode = location.pathname.match(/^\/challenge\/([^/]+)/)?.[1] ?? null;
  const isAdminPage = location.pathname === '/admin';
  const isDailyPage = location.pathname === '/daily';
  const isLeaguePage = location.pathname === '/league';
  const isPublicPage = isLeaguePage || isDailyPage || isAdminPage || isLeaderboardPage || profileUsername !== null || challengeCode !== null;
  // Pages that use the full content width, without the lesson / practice side panel.
  const isWidePage = isStatsPage || isGameZone || isPublicPage;
  const isModesPage = !isStatsPage && !isLearningPage && !isGameZone && !isPublicPage;
  const selectedWordCount = wordPreset === 'custom'
    ? Math.max(1, Math.min(500, Number.parseInt(customWordCount, 10) || 1))
    : Number(wordPreset);
  const deckLength = typingMode === 'quote' ? quoteLength : undefined;
  const currentSentence = sentencesFor(sentenceDeck, deckLength, difficulty === 'easy')[0];
  const runText = useMemo(() => isModesPage ? buildPracticeText({
    sentences: sentencesFor(sentenceDeck, deckLength, difficulty === 'easy'),
    difficulty,
    mode: typingMode,
    timeLimitSeconds,
    wordCount: selectedWordCount,
    quoteLength,
    includePunctuation,
    includeNumbers,
  }) : beginnerPracticeMode === 'words'
    ? buildLessonPracticeText(lesson, lessonPrompt, beginnerWordCount)
    : lessonPrompt, [isModesPage, sentenceDeck, lessonPrompt, lesson, beginnerPracticeMode, beginnerWordCount, difficulty, typingMode, timeLimitSeconds, selectedWordCount, quoteLength, includePunctuation, includeNumbers]);
  const isComplete = finishedAt !== null;
  // Saved as it is typed, in coarse steps, so that leaving mid-run or on the result screen still
  // counts those sentences as seen. The deck on screen only moves on for the next test.
  const typedSteps = isModesPage && startedAt !== null ? Math.ceil(input.length / 40) : 0;
  useEffect(() => {
    saveSentenceDeck(typedSteps ? advanceDeck(sentenceDeck, typedSteps * 40, deckLength, difficulty === 'easy') : sentenceDeck);
  }, [sentenceDeck, typedSteps, isComplete, deckLength, difficulty]);
  const isTimedMode = isModesPage ? typingMode === 'time' : isLearningPage && beginnerPracticeMode === 'time';
  const elapsedSeconds = startedAt === null
    ? 0
    : Math.max(0, Math.floor(((finishedAt ?? now) - startedAt) / 1000));
  const metrics = calculateMetrics(runText, input, elapsedSeconds);
  const groups = Array.from(new Set(lessons.map((item) => item.group)));
  const lessonKeys = useMemo(() => new Set(Array.from(lesson.text.toLowerCase()).filter((character) => character !== ' ')), [lesson.text]);
  // "A S D F" style lessons introduce single keys; others ("WORD PRACTICE") name a skill instead.
  const lessonKeyTokens = useMemo(() => {
    const tokens = lesson.keys.split(/\s+/).filter(Boolean);
    return tokens.every((token) => token.length === 1) ? tokens : null;
  }, [lesson.keys]);
  const newLessonKeys = useMemo(() => (lessonKeyTokens ? new Set(lessonKeyTokens.map((key) => key.toLowerCase())) : undefined), [lessonKeyTokens]);
  const remainingSeconds = isTimedMode ? Math.max(0, timeLimitSeconds - elapsedSeconds) : elapsedSeconds;
  const countdownSeconds = countdownEndsAt === null ? null : Math.max(0, Math.ceil((countdownEndsAt - now) / 1000));
  const [openStage, setOpenStage] = useState<string | null>(null); // null: the stage of the lesson on screen
  const finishedRun = finishedAt !== null;
  // Read once per page or finished run, not on every keystroke.
  const guestRunCount = useMemo(() => (user ? 0 : getGuestRuns().length), [user, finishedRun, location.pathname]);
  // Sidebar "Today's goal": the account's numbers when signed in, otherwise this device's guest runs.
  const sidebarGoal = useMemo(() => {
    if (user && !stats?.typingWeek) return null;
    const runs = user ? [] : getGuestRuns();
    const days = user ? stats!.typingWeek : guestWeek(runs);
    const seconds = days[days.length - 1].seconds;
    const minutes = user ? stats!.dailyMinutes : DEFAULT_GOAL_MINUTES;
    return {
      seconds,
      minutes,
      share: Math.min(1, seconds / (minutes * 60)),
      streak: user ? stats!.currentStreak : guestStreak(runs),
      label: seconds >= minutes * 60 ? `${shortTime(seconds)} today` : `${seconds < 60 && seconds > 0 ? shortTime(seconds) : Math.floor(seconds / 60)} of ${minutes} min`,
      week: days.map((day) => ({ letter: 'SMTWTFS'[new Date(`${day.date}T00:00:00.000Z`).getUTCDay()], played: day.runs > 0 })),
    };
  }, [user, stats, finishedRun, guestSaves, location.pathname]);
  const guestPlayedDaily = useMemo(() => !user && getGuestRuns().some((run) => run.dailyDate === new Date().toISOString().slice(0, 10)), [user, location.pathname]);
  const playerLevel = stats ? levelInfo(stats.totalXp) : null;
  const accountMenu = useRef<HTMLDetailsElement>(null);
  const headerMenu = useRef<HTMLDetailsElement>(null);
  // A <details> stays open until its summary is clicked again, so close it the way a menu closes.
  useEffect(() => {
    const close = (event: Event) => {
      for (const menu of [accountMenu.current, headerMenu.current]) {
        if (!menu?.open) continue;
        if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.contains(event.target as Node)) menu.open = false;
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, []);
  const todayKey = new Date().toISOString().slice(0, 10);
  const page = isStatsPage ? { title: 'My progress', icon: ProgressIcon, tint: 'stats' }
    : isDailyPage ? { title: 'Daily challenge', icon: DailyIcon, tint: 'daily' }
    : isLeaguePage ? { title: 'Weekly league', icon: LeagueIcon, tint: 'league' }
    : isAdminPage ? { title: 'Admin', icon: DashboardIcon, tint: 'other' }
    : isGameZone ? { title: 'Race online', icon: RaceIcon, tint: 'race' }
    : isLeaderboardPage ? { title: 'Leaderboard', icon: LeaderboardIcon, tint: 'board' }
    : profileUsername ? { title: 'Profile', icon: UserRound, tint: 'other' }
    : challengeCode ? { title: 'Challenge', icon: Trophy, tint: 'race' }
    : isModesPage ? { title: 'Speed test', icon: SpeedIcon, tint: 'test' }
    : { title: 'Learn to type', icon: LearnIcon, tint: 'learn' };
  const dailyPending = !(user
    ? stats?.dailyDoneToday || sessions.some((session) => session.mode === 'daily' && session.createdAt.slice(0, 10) === todayKey)
    : guestPlayedDaily) && (!user || stats !== null);
  const dailyDone = !dailyPending && (!user || stats !== null);
  useEffect(() => {
    if (location.pathname !== '/' || !user || !stats || stats.gamesPlayed > 0 || localStorage.getItem(STARTED_KEY)) return;
    navigate('/start', { replace: true });
  }, [location.pathname, user, stats, navigate]);
  const completedLessonIds = new Set((stats?.lessonProgress ?? []).map(({ lessonId }) => lessonId));
  const lessonBests = new Map((stats?.lessonProgress ?? []).map(({ lessonId, bestWpm }) => [lessonId, bestWpm]));
  const nextChallenge = lessons.find((item) => !completedLessonIds.has(item.id)) ?? lessons[lessons.length - 1];
  // Learn to type opens on the first lesson still to do, once per visit and never over a lesson already under way.
  const didOpenNextLesson = useRef(false);
  useLayoutEffect(() => {
    if (!user) didOpenNextLesson.current = false;
    if (!user || !stats || didOpenNextLesson.current) return;
    didOpenNextLesson.current = true;
    if (completedLessonIds.size === lessons.length || nextChallenge.id === selectedId) return;
    if (isLearningPage && (startedAt !== null || countdownEndsAt !== null)) return;
    setSelectedId(nextChallenge.id);
    setLessonPrompt(buildLessonPracticeText(nextChallenge));
  }, [user, stats]);
  useEffect(() => { if (user && stats) localStorage.setItem(NEXT_LESSON_KEY, nextChallenge.id); }, [user, stats]);
  const raceWins = stats?.raceStats?.wins ?? 0;
  // One fact beside the page title, left out until there is something to show.
  const guestTop = useMemo(() => (user ? 0 : guestBest((run) => run.mode !== 'race')), [user, finishedRun, location.pathname]);
  const testBest = user ? stats?.bestWpm ?? 0 : guestTop;
  const raceBest = stats?.raceStats?.bestWpm ?? 0;
  const pageFact = isModesPage && testBest > 0 ? `Best ${Math.round(testBest)} WPM`
    : isGameZone && raceBest > 0 ? `Best ${Math.round(raceBest)} WPM`
    : null;
  // One thing to do next: today's challenge while it is waiting, otherwise a race. A lesson is its own next step.
  const nextStep = isLearningPage ? null : dailyPending
    ? (isDailyPage ? null : { to: '/daily', label: 'Play today’s challenge', icon: DailyIcon })
    : (isGameZone || (user && !stats) ? null : { to: '/game-zone', label: 'Quick race', icon: RaceIcon });

  // A timed passage is thousands of characters long, far more than fits on screen. Draw only up to a
  // little past the cursor (growing in steps), and keep the timer ticks from redrawing the text at all.
  const renderedLength = Math.ceil((input.length + 500) / 250) * 250;
  const characterSpans = useMemo(() => Array.from(runText.slice(0, renderedLength), (character, index) => {
    const typedCharacter = input[index];
    const className = typedCharacter === undefined
      ? index === input.length ? 'character character-current' : 'character'
      : typedCharacter === character ? 'character character-correct' : 'character character-wrong';
    return <span className={className} key={`${isModesPage ? 'sentence' : lesson.id}-${index}`}>{character}</span>;
  }), [runText, renderedLength, input, isModesPage, lesson.id]);

  const caret = useRef<HTMLElement>(null);
  const placeCaret = () => {
    const current = typingCopy.current?.querySelector<HTMLElement>('.character-current');
    if (!current) return;
    if (caret.current) {
      caret.current.style.transform = `translate(${current.offsetLeft}px, ${current.offsetTop}px)`;
      caret.current.style.height = `${current.offsetHeight}px`;
    }
    // Which line of the box is being typed, so the lines after it can be dimmer. The text scrolls to
    // keep the cursor on the second line, so past the first line this stays 1.
    const line = Math.round(current.offsetTop / Number.parseFloat(getComputedStyle(typingCopy.current!).lineHeight));
    typingWindow.current?.style.setProperty('--typing-line', String(Math.min(line, 1)));
  };

  useLayoutEffect(() => {
    setTypingLineOffset(getTypingLineOffset(typingWindow.current, typingCopy.current));
    placeCaret();
  });

  useEffect(() => {
    const windowElement = typingWindow.current;
    if (!windowElement) return;
    const observer = new ResizeObserver(() => {
      setTypingLineOffset(getTypingLineOffset(windowElement, typingCopy.current));
      placeCaret();
    });
    document.fonts?.ready.then(placeCaret);
    observer.observe(windowElement);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if ((!startedAt && countdownEndsAt === null) || finishedAt) return;
    const timer = window.setInterval(() => {
      const currentTime = Date.now();
      setNow(currentTime);
      if (countdownEndsAt !== null && currentTime >= countdownEndsAt) {
        setStartedAt(countdownEndsAt);
        setCountdownEndsAt(null);
      } else if (startedAt !== null && isTimedMode && currentTime - startedAt >= timeLimitSeconds * 1000) {
        setFinishedAt(startedAt + timeLimitSeconds * 1000);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [startedAt, countdownEndsAt, finishedAt, timeLimitSeconds, isTimedMode]);

  useEffect(() => {
    if ((isModesPage || isLearningPage) && startedAt !== null) {
      textInput.current?.focus({ preventScroll: true });
    }
  }, [isModesPage, isLearningPage, startedAt]);

  useEffect(() => {
    if (!token) {
      setSessions([]);
      return;
    }
    getSessions(token).then(({ sessions: saved }) => setSessions(saved)).catch(() => setSessions([]));
  }, [token, isStatsPage]);

  useEffect(() => {
    if (!token) {
      setStats(null);
      return;
    }
    getStats(token).then(({ stats: accountStats }) => setStats(accountStats)).catch(() => setStats(null));
  }, [token]);

  useEffect(() => {
    // Nothing typed (the clock just ran out) is not a run worth saving.
    if (!isComplete || didSave.current || metrics.typedCharacters === 0) return;
    didSave.current = true;
    const record: PracticeResult = {
      lessonId: isModesPage ? 'sentence-mode' : lesson.id,
      sentence: isModesPage ? currentSentence : '',
      mode: isModesPage ? typingMode : beginnerPracticeMode,
      difficulty: isModesPage ? difficulty : 'easy',
      timeLimitSeconds: isTimedMode ? timeLimitSeconds : 0,
      wordCount: isModesPage && typingMode === 'words' ? selectedWordCount : !isModesPage && beginnerPracticeMode === 'words' ? beginnerWordCount : 0,
      quoteLength: isModesPage && typingMode === 'quote' ? quoteLength : 'short',
      includePunctuation: isModesPage && includePunctuation,
      includeNumbers: isModesPage && includeNumbers,
      wpm: metrics.wpm,
      accuracy: metrics.accuracy,
      mistakes: metrics.mistakes,
      durationSeconds: elapsedSeconds,
      keyStats: calculateKeyStats(runText, input),
    };
    if (isModesPage && startedAt !== null && finishedAt !== null && finishedAt > startedAt) {
      // A little past the cursor is all the playback ever shows.
      saveReplay(replayOwner, { text: runText.slice(0, input.length + 120), keys: runKeys.current, seconds: (finishedAt - startedAt) / 1000, playedAt: new Date(finishedAt).toISOString() });
      setReplaySaves((count) => count + 1);
    }
    if (!token) {
      addGuestRun(record);
      setRunTimeNote(timeNote(guestWeek(getGuestRuns()), DEFAULT_GOAL_MINUTES));
      // Guest runs are read from storage while rendering, so ask for one more render.
      setGuestSaves((count) => count + 1);
      return;
    }
    setSaveMessage('Saving result…');
    const thisRun = runCount.current;
    saveSession(token, record).then(({ session }) => {
      setSessions((current) => [session, ...current].slice(0, 10));
      setEarnedXp(session.xpEarned ?? 0);
      getStats(token).then(({ stats: accountStats }) => {
        setStats(accountStats);
        // A slow answer must not land on the next run.
        if (runCount.current === thisRun) setRunTimeNote(timeNote(accountStats.typingWeek ?? [], accountStats.dailyMinutes));
      }).catch(() => undefined);
      setSaveMessage('Result saved to your practice history.');
    }).catch(() => setSaveMessage('Result complete. It could not be saved right now.'));
  }, [isComplete, token, lesson.id, currentSentence, isModesPage, typingMode, beginnerPracticeMode, beginnerWordCount, difficulty, timeLimitSeconds, selectedWordCount, quoteLength, includePunctuation, includeNumbers, metrics.wpm, metrics.accuracy, metrics.mistakes, elapsedSeconds, isTimedMode]);

  // Each page owns its own run: leaving Beginner Learning / Typing Modes must not carry typed text,
  // a running timer or a started countdown over to the other page.
  const lastPath = useRef(location.pathname);
  useEffect(() => {
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    resetPractice(selectedId, false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // A page left open overnight still shows yesterday as today, so look again when the player comes back.
  const statsDay = stats?.typingWeek?.[6]?.date;
  useEffect(() => {
    if (!token || !statsDay) return;
    const check = () => {
      if (document.visibilityState === 'visible' && localDay() !== statsDay) getStats(token).then(({ stats: accountStats }) => setStats(accountStats)).catch(() => undefined);
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); };
  }, [token, statsDay]);

  async function changeDailyMinutes(dailyMinutes: number) {
    const before = stats?.dailyMinutes;
    const show = (minutes: number) => setStats((current) => current && { ...current, dailyMinutes: minutes });
    show(dailyMinutes);
    try {
      await updateProfile(token, { dailyMinutes });
      return true;
    } catch {
      if (before) show(before);
      return false;
    }
  }

  function refreshAccountData() {
    if (!token) return;
    getSessions(token).then(({ sessions: saved }) => setSessions(saved)).catch(() => undefined);
    getStats(token).then(({ stats: accountStats }) => setStats(accountStats)).catch(() => undefined);
  }

  function resetPractice(nextLessonId = selectedId, shouldFocus = true, closePanel = true) {
    runSamples.current = [];
    runKeys.current = [];
    setSharingRun(false);
    // A run that was started counts as seen, so the next one gets new text.
    if (startedAt !== null) dealNewText();
    setSelectedId(nextLessonId);
    setInput('');
    setStartedAt(null);
    setCountdownEndsAt(null);
    setFinishedAt(null);
    setNow(Date.now());
    setSaveMessage('');
    setEarnedXp(null);
    setRunTimeNote('');
    runCount.current += 1;
    didSave.current = false;
    if (closePanel) setMobileMenuOpen(false);
    if (shouldFocus) window.setTimeout(() => textInput.current?.focus({ preventScroll: true }), 0);
  }

  // Lessons wait for Start, so nobody is timed before their fingers are in place.
  // The speed test starts its clock on the first keystroke.
  const needsStart = isLearningPage;

  // With a mouse and keyboard, the test is ready to type the moment the page is.
  useEffect(() => {
    if (isModesPage && !isComplete && window.matchMedia?.('(pointer: fine)').matches) textInput.current?.focus({ preventScroll: true });
  }, [isModesPage, isComplete]);

  // After a click on a setting, typing a letter still goes into the test.
  useEffect(() => {
    if (!isModesPage || isComplete || sharingRun) return;
    function typeAnywhere(event: globalThis.KeyboardEvent) {
      if (event.key.length !== 1 || event.key === ' ' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target === document.body || target.closest('.speed-bar button') || (target.closest('.speed-bar input') && !/\d/.test(event.key))) textInput.current?.focus({ preventScroll: true });
    }
    window.addEventListener('keydown', typeAnywhere);
    return () => window.removeEventListener('keydown', typeAnywhere);
  }, [isModesPage, isComplete, sharingRun]);

  const isRunning = isModesPage && startedAt !== null && !isComplete;
  useBusy((isModesPage || isLearningPage) && (startedAt !== null || countdownEndsAt !== null) && !isComplete ? 'test' : null);
  const wordsDone = input.split(' ').length - 1;
  const modeBest = !isModesPage ? 0 : !user
    ? guestBest((run) => !run.lessonId.startsWith('lesson-') && run.mode === typingMode && (typingMode === 'time' ? run.timeLimitSeconds === timeLimitSeconds : typingMode === 'words' ? run.wordCount === selectedWordCount : false))
    : typingMode === 'quote' ? 0 : stats?.modeRecords.find((record) => record.mode === typingMode && record.target === (typingMode === 'time' ? timeLimitSeconds : selectedWordCount))?.bestWpm ?? 0;

  function startModePractice() {
    const startTime = Date.now();
    resetPractice(selectedId, false, false);
    setNow(startTime);
    setCountdownEndsAt(startTime + (isModesPage ? 5000 : 3000));
  }

  useEffect(() => {
    if (!needsStart || startedAt !== null || countdownEndsAt !== null) return;
    function startOnEnter(event: globalThis.KeyboardEvent) {
      // Only when nothing else is focused, so Enter still works on buttons and fields.
      if (event.key === 'Enter' && event.target === document.body) startModePractice();
    }
    window.addEventListener('keydown', startOnEnter);
    return () => window.removeEventListener('keydown', startOnEnter);
  });

  function handleTyping(event: FormEvent<HTMLTextAreaElement>) {
    if (needsStart && startedAt === null) return;
    const nextInput = event.currentTarget.value.slice(0, runText.length);
    setInput(nextInput);
    const typedAt = Date.now();
    if (nextInput.length > 0 && startedAt === null) setStartedAt(typedAt);
    addSample(runSamples.current, typedAt - (startedAt ?? typedAt), nextInput.length);
    addKey(runKeys.current, typedAt - (startedAt ?? typedAt), input, nextInput);
    keySound(runText, input, nextInput);
    if (!isTimedMode && nextInput.length >= runText.length) setFinishedAt(Date.now());
  }

  function selectLesson(nextLessonId: string) {
    if (isStatsPage || isModesPage) navigate('/learn');
    const nextLesson = lessons.find((item) => item.id === nextLessonId);
    if (nextLesson) {
      didOpenNextLesson.current = true;
      setOpenStage(nextLesson.group);
      setLessonPrompt(buildLessonPracticeText(nextLesson, runText));
    }
    resetPractice(nextLessonId);
  }

  function dealNewText() {
    setSentenceDeck((deck) => advanceDeck(deck, input.length, deckLength, difficulty === 'easy'));
  }

  function startNewSentence() {
    if (startedAt === null) dealNewText();
    resetPractice(selectedId, false, false);
  }

  function startNewLessonSentence() {
    setLessonPrompt(buildLessonPracticeText(lesson, runText));
    resetPractice(selectedId, false, false);
  }

  function advanceLesson() {
    const currentIndex = lessons.findIndex((item) => item.id === selectedId);
    const next = lessons[(currentIndex + 1) % lessons.length];
    selectLesson(next.id);
  }

  // The lesson settings and account menus close on a tap outside it, or Escape.
  useEffect(() => {
    const close = (event: Event) => {
      if (event instanceof globalThis.KeyboardEvent && event.key !== 'Escape') return;
      document.querySelectorAll('details.ln-settings[open], details.player-menu[open]').forEach((menu) => {
        if (event.type === 'keydown' || !menu.contains(event.target as Node)) menu.removeAttribute('open');
      });
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, []);

  function handleTypingKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (isModesPage && event.key === 'Tab' && !event.shiftKey && startedAt === null) {
      event.preventDefault();
      startNewSentence();
      return;
    }
    // Escape restarts a run; before one starts it leaves the text, so keyboard users can move on.
    if (isModesPage && event.key === 'Escape' && startedAt !== null) {
      resetPractice(selectedId, false, false);
      return;
    }
    if (event.key === 'Escape') textInput.current?.blur();
  }

  return (
    <div className={`app-shell ${navCollapsed ? 'nav-collapsed' : ''} ${isRunning ? 'fx-running' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <Link className="brand" to="/" aria-label="KeyRush home">
            <span className="brand-mark"><Logo size={36} /></span>
            <span className="brand-text"><span className="brand-name">KeyRush<span className="brand-period">.</span></span></span>
          </Link>
          <button type="button" className="nav-toggle" onClick={() => setNavCollapsed((value) => !value)} aria-label={navCollapsed ? 'Expand menu' : 'Collapse menu'} aria-pressed={navCollapsed} title={navCollapsed ? 'Expand menu' : 'Collapse menu'}>
            {navCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
        <div className="sidebar-scroll">
        <nav className="primary-nav" aria-label="Main navigation">
          <Link className={`primary-nav-link ${isModesPage ? 'primary-nav-link-active' : ''}`} to="/" aria-label="Speed test" aria-current={isModesPage ? 'page' : undefined} title="Speed test">
            <SpeedIcon /><span className="nav-copy">Speed test</span>
          </Link>
          <Link className={`primary-nav-link ${isGameZone ? 'primary-nav-link-active' : ''}`} to="/game-zone" aria-label="Race online" aria-current={isGameZone ? 'page' : undefined} title="Race online">
            <RaceIcon /><span className="nav-copy">Race online</span>
            {raceWins > 0 && <span className="nav-meta" title={`${raceWins} races won`}>{raceWins} {raceWins === 1 ? 'win' : 'wins'}</span>}
          </Link>
          <Link className={`primary-nav-link ${isDailyPage ? 'primary-nav-link-active' : ''}`} to="/daily" aria-label={dailyDone ? 'Daily challenge, done today' : 'Daily challenge'} aria-current={isDailyPage ? 'page' : undefined} title="Daily challenge">
            <DailyIcon /><span className="nav-copy">Daily challenge</span>
            {dailyPending && <span className="nav-new" title="Today’s challenge is waiting">New</span>}
            {dailyDone && <Check className="nav-done" size={16} aria-hidden="true" />}
          </Link>
          <span className="nav-group-title">Compete</span>
          <Link className={`primary-nav-link ${isLeaderboardPage ? 'primary-nav-link-active' : ''}`} to="/leaderboard" aria-label="Leaderboard" aria-current={isLeaderboardPage ? 'page' : undefined} title="Leaderboard">
            <LeaderboardIcon /><span className="nav-copy">Leaderboard</span>
          </Link>
          <Link className={`primary-nav-link ${isLeaguePage ? 'primary-nav-link-active' : ''}`} to="/league" aria-label="Weekly league" aria-current={isLeaguePage ? 'page' : undefined} title="Weekly league">
            <LeagueIcon /><span className="nav-copy">Weekly league</span>
          </Link>
          <span className="nav-group-title">Improve</span>
          <Link className={`primary-nav-link ${isLearningPage ? 'primary-nav-link-active' : ''}`} to="/learn" aria-label="Learn to type" aria-current={isLearningPage ? 'page' : undefined} title="Learn to type">
            <LearnIcon /><span className="nav-copy">Learn to type</span>
            {completedLessonIds.size > 0 && <span className="nav-meta">{completedLessonIds.size}/{lessons.length}</span>}
          </Link>
          <Link className={`primary-nav-link ${isStatsPage ? 'primary-nav-link-active' : ''}`} to="/stats" aria-label="My progress" aria-current={isStatsPage ? 'page' : undefined} title="My progress">
            <ProgressIcon /><span className="nav-copy">My progress</span>
          </Link>
          {user?.isAdmin && (
            <>
              <span className="nav-rule" aria-hidden="true" />
              <Link className={`primary-nav-link ${isAdminPage ? 'primary-nav-link-active' : ''}`} to="/admin" aria-label="Admin dashboard" aria-current={isAdminPage ? 'page' : undefined} title="Admin dashboard">
                <DashboardIcon /><span className="nav-copy">Dashboard</span>
              </Link>
            </>
          )}
        </nav>

        </div>
        <div className="sidebar-bottom">
          {sidebarGoal && (user || sidebarGoal.week.some((day) => day.played)) && (
            <Link className="side-week" to={user ? '/stats' : '/'} title={`${sidebarGoal.streak} day streak`} aria-label={`${sidebarGoal.streak} day streak. Typing time: ${sidebarGoal.label}`}>
              <span className="side-week-head">
                <Flame size={16} aria-hidden="true" />
                <b>{sidebarGoal.streak > 0 ? <>{sidebarGoal.streak}<span> day streak</span></> : <span>Start a streak</span>}</b>
                <small>{sidebarGoal.label}</small>
              </span>
              <span className="side-week-days" aria-hidden="true">
                {sidebarGoal.week.map((day, index) => {
                  const today = index === 6;
                  const fill = today ? sidebarGoal.share : day.played ? 1 : 0;
                  return <span key={index} className={today ? 'side-week-today' : ''}><i><i style={{ width: `${fill * 100}%` }} /></i>{day.letter}</span>;
                })}
              </span>
            </Link>
          )}
          {user ? (
            <details className="player-card" ref={accountMenu}>
              <summary className="player-top" aria-label="Account menu" title="Account menu">
                <span className="player-avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
                <span className="player-who">
                  <strong title={user.name}>{user.name}</strong>
                  <span className="player-sub">{playerLevel ? `Level ${playerLevel.level}` : 'Signed in'}</span>
                  {playerLevel && <span className="player-xp" aria-hidden="true"><i style={{ width: `${playerLevel.fraction * 100}%` }} /></span>}
                </span>
                <ChevronsUpDown className="player-chevron" size={16} aria-hidden="true" />
              </summary>
              <div className="player-pop" onClick={(event) => { if ((event.target as Element).closest('a, button')) event.currentTarget.parentElement?.removeAttribute('open'); }}>
                {playerLevel && (
                  <div className="player-level">
                    <p><strong>{playerLevel.title}</strong><span>{playerLevel.toNext} XP to level {playerLevel.level + 1}</span></p>
                    <div aria-hidden="true"><i style={{ width: `${playerLevel.fraction * 100}%` }} /></div>
                  </div>
                )}
                <Link to={user.username ? `/u/${user.username}` : '/stats'} title="View profile"><UserRound size={16} aria-hidden="true" />View profile</Link>
                <button type="button" className="player-signout" title="Sign out" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />Sign out</button>
              </div>
            </details>
          ) : (
            <div className="account-card account-card-guest">
              <div className="account-guest-copy"><strong>Playing as guest</strong><span>{guestRunCount > 0 ? `${guestRunCount} ${guestRunCount === 1 ? 'run' : 'runs'} saved on this device. Sign up to keep ${guestRunCount === 1 ? 'it' : 'them'} for good.` : 'Sign up free to keep your scores, streaks and race wins.'}</span></div>
              <Link className="account-signin" to="/signup" aria-label="Create a free account" title="Create a free account"><UserRound size={15} /><span>Create free account</span></Link>
              <Link className="account-login" to="/login">I already have an account</Link>
            </div>
          )}
        </div>
      </aside>
      {!isWidePage && (
        <aside className={`lesson-panel ${isModesPage ? 'lesson-panel-modes' : ''} ${mobileMenuOpen ? 'lesson-panel-open' : ''}`}>
          <nav className="mobile-primary-links" aria-label="Main navigation">
            <Link className="primary-nav-link" to="/game-zone" aria-label="Race online" onClick={() => setMobileMenuOpen(false)}><RaceIcon size={17} /><span>Race online</span></Link>
            <Link className="primary-nav-link" to="/daily" aria-label="Daily challenge" onClick={() => setMobileMenuOpen(false)}><DailyIcon size={17} /><span>Daily</span></Link>
            <Link className={`primary-nav-link ${isModesPage ? 'primary-nav-link-active' : ''}`} to="/" aria-label="Speed test" onClick={() => setMobileMenuOpen(true)}><SpeedIcon size={17} /><span>Speed test</span></Link>
            <Link className={`primary-nav-link ${isLeaderboardPage ? 'primary-nav-link-active' : ''}`} to="/leaderboard" aria-label="Leaderboard" onClick={() => setMobileMenuOpen(false)}><LeaderboardIcon size={17} /><span>Leaderboard</span></Link>
            <Link className="primary-nav-link" to="/league" aria-label="Weekly league" onClick={() => setMobileMenuOpen(false)}><LeagueIcon size={17} /><span>League</span></Link>
            <Link className={`primary-nav-link ${isLearningPage ? 'primary-nav-link-active' : ''}`} to="/learn" aria-label="Learn to type" onClick={() => setMobileMenuOpen(true)}><LearnIcon size={17} /><span>Learn to type</span></Link>
            <Link className="primary-nav-link" to="/stats" aria-label="My progress" onClick={() => setMobileMenuOpen(false)}><ProgressIcon size={17} /><span>My progress</span></Link>
            {user?.isAdmin && <Link className="primary-nav-link" to="/admin" aria-label="Admin dashboard" onClick={() => setMobileMenuOpen(false)}><DashboardIcon size={17} /><span>Admin</span></Link>}
          </nav>
          <div className="lesson-panel-heading">
            <div><span className="lesson-panel-kicker">{isModesPage ? 'TYPING MODES' : 'BEGINNER LEARNING'}</span><strong>{isModesPage ? 'Practice setup' : 'Your path'}</strong></div>
            {isModesPage && <span className="lesson-panel-total">03 MODES</span>}
            {isLearningPage && <span className="np-count"><b>{completedLessonIds.size}</b> of {lessons.length} lessons</span>}
          </div>
          {isLearningPage && <>
          <div className="lesson-nav np-stages">
            {groups.map((group) => {
              const stageLessons = lessons.filter((item) => item.group === group);
              const stageCompleted = stageLessons.filter((item) => completedLessonIds.has(item.id)).length;
              const isOpen = (openStage ?? lesson.group) === group;
              const isDone = stageCompleted === stageLessons.length;
              return (
                <section className={`np-stage ${isDone || lesson.group === group ? 'np-stage-lit' : ''}`} key={group}>
                  <button type="button" className="np-row" aria-expanded={isOpen} onClick={() => setOpenStage(isOpen ? '' : group)}>
                    <span>{group.replace(/^Stage \d+: /, '')}</span>
                    <small>{isDone ? 'Done' : `${stageCompleted} of ${stageLessons.length}`}</small>
                    {/* one segment per lesson: finished, next, still to come */}
                    <span className="np-bars" aria-hidden="true">
                      {stageLessons.map((item) => <i key={item.id} className={completedLessonIds.has(item.id) ? 'np-bar-done' : item === nextChallenge ? 'np-bar-next' : ''} />)}
                    </span>
                  </button>
                  {isOpen && <div className="np-lessons">
                    {stageLessons.map((item) => {
                      const bestWpm = lessonBests.get(item.id);
                      const isCompleted = completedLessonIds.has(item.id);
                      return (
                        <button
                          type="button"
                          className={`np-lesson ${selectedId === item.id ? 'np-lesson-active' : ''}`}
                          key={item.id}
                          onClick={() => selectLesson(item.id)}
                          aria-current={selectedId === item.id ? 'page' : undefined}
                        >
                          <span>{item.title}</span>
                          {/* a finished lesson shows its best speed, or a tick when there is none */}
                          {bestWpm ? <small title="Finished. Your best speed">{Math.round(bestWpm)} wpm</small>
                            : isCompleted ? <Check size={14} strokeWidth={2.5} aria-label="Completed" /> : item === nextChallenge && <Play size={11} fill="currentColor" aria-label="Next lesson" />}
                        </button>
                      );
                    })}
                  </div>}
                </section>
              );
            })}
          </div>
          </>}
        </aside>
      )}
      {isWidePage && mobileMenuOpen && (
        <aside className="mobile-nav-panel">
          <nav className="mobile-primary-links" aria-label="Main navigation">
            <Link className={`primary-nav-link ${isGameZone ? 'primary-nav-link-active' : ''}`} to="/game-zone" aria-label="Race online" onClick={() => setMobileMenuOpen(true)}><RaceIcon size={17} /><span>Race online</span></Link>
            <Link className="primary-nav-link" to="/daily" aria-label="Daily challenge" onClick={() => setMobileMenuOpen(false)}><DailyIcon size={17} /><span>Daily</span></Link>
            <Link className="primary-nav-link" to="/" aria-label="Speed test" onClick={() => setMobileMenuOpen(true)}><SpeedIcon size={17} /><span>Speed test</span></Link>
            <Link className={`primary-nav-link ${isLeaderboardPage ? 'primary-nav-link-active' : ''}`} to="/leaderboard" aria-label="Leaderboard" onClick={() => setMobileMenuOpen(false)}><LeaderboardIcon size={17} /><span>Leaderboard</span></Link>
            <Link className="primary-nav-link" to="/league" aria-label="Weekly league" onClick={() => setMobileMenuOpen(false)}><LeagueIcon size={17} /><span>League</span></Link>
            <Link className="primary-nav-link" to="/learn" aria-label="Learn to type" onClick={() => setMobileMenuOpen(true)}><LearnIcon size={17} /><span>Learn to type</span></Link>
            <Link className={`primary-nav-link ${isStatsPage ? 'primary-nav-link-active' : ''}`} to="/stats" aria-label="My progress" onClick={() => setMobileMenuOpen(false)}><ProgressIcon size={17} /><span>My progress</span></Link>
            {user?.isAdmin && <Link className="primary-nav-link" to="/admin" aria-label="Admin dashboard" onClick={() => setMobileMenuOpen(false)}><DashboardIcon size={17} /><span>Admin</span></Link>}
          </nav>
        </aside>
      )}
      {mobileMenuOpen && <button className="mobile-backdrop" onClick={() => setMobileMenuOpen(false)} aria-label="Close menu" />}

      <main className={`studio-main ${isWidePage ? 'studio-main-stats' : ''} ${isModesPage ? 'studio-main-modes' : ''}`}>
        <header className="topbar">
          <div className="topbar-left">
            {isLearningPage && <button className="mobile-menu-button icon-button" onClick={() => setMobileMenuOpen((open) => !open)} aria-label={mobileMenuOpen ? 'Close lessons' : 'Open lessons'}>
              {mobileMenuOpen ? <X size={16} /> : <ListOrdered size={16} />} Lessons
            </button>}
            <span className="tb-title" style={{ '--tint': `var(--tint-${page.tint})` } as CSSProperties}>
              <span aria-hidden="true"><page.icon size={16} /></span>
              <strong>{page.title}</strong>
            </span>
            {pageFact && <span className="tb-fact">{pageFact}</span>}
          </div>
          <div className="topbar-right">
            {/* A lone "1 online" is only the player themselves. */}
            {online !== null && online > 1 && <OnlineMenu online={online} token={token} />}
            {stats && (
              <Link className="tb-today" to="/stats" title={`${stats.currentStreak} day streak. Typing time: ${sidebarGoal?.label ?? ''}.`}>
                <span className={stats.currentStreak > 0 ? 'tb-hot' : ''}><Flame size={14} aria-hidden="true" /><b>{stats.currentStreak}</b><span className="visually-hidden"> day streak</span></span>
                {sidebarGoal && <span>{sidebarGoal.label}</span>}
              </Link>
            )}
            {nextStep && <Link className="tb-next" to={nextStep.to}><nextStep.icon size={17} />{nextStep.label}</Link>}
            <button className="icon-button theme-switch" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} title="Change appearance">
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            {!user && <Link className="topbar-signin" to="/login">Sign in <ArrowUpRight size={14} /></Link>}
            {user && (
              <details className="tb-profile" ref={headerMenu}>
                <summary className="tb-avatar" aria-label="Account menu" title={user.name}>{user.name.trim().charAt(0).toUpperCase()}</summary>
                <div className="tb-profile-pop" onClick={(event) => { if ((event.target as Element).closest('a, button')) event.currentTarget.parentElement?.removeAttribute('open'); }}>
                  <div className="tb-profile-who"><strong title={user.name}>{user.name}</strong><span>{playerLevel ? `Level ${playerLevel.level}` : 'Signed in'}</span></div>
                  <Link to={user.username ? `/u/${user.username}` : '/stats'}><UserRound size={16} aria-hidden="true" />View profile</Link>
                  <Link to="/stats"><ProgressIcon size={16} />My progress</Link>
                  <button type="button" className="tb-signout" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />Sign out</button>
                </div>
              </details>
            )}
          </div>
        </header>

        <div ref={pageRef} className={`studio-content ${isStatsPage ? 'studio-content-stats' : ''} ${isModesPage ? 'studio-content-modes' : ''}`}>
          {!isWidePage && <section className={`practice-heading ${isModesPage ? 'practice-heading-modes' : ''}`}>
            <div>
              {isModesPage ? (
                <p className="eyebrow"><span className="eyebrow-bar" /> {typingMode === 'time' ? 'Race the clock' : typingMode === 'words' ? 'Finish a set number of words' : 'Type real sentences'}</p>
              ) : (() => {
                const stageLessons = lessons.filter((item) => item.group === lesson.group);
                const place = stageLessons.indexOf(lesson) + 1;
                return (
                  <p className="eyebrow ln-eyebrow">
                    <span>Stage {stages.indexOf(lesson.group) + 1} · {lesson.group.replace(/^Stage \d+: /, '')}</span>
                    {/* one segment per lesson in this stage: finished, current, still to come */}
                    <span className="ln-steps" role="img" aria-label={`Lesson ${place} of ${stageLessons.length} in this stage`}>
                      {stageLessons.map((item) => <i key={item.id} title={item.title} className={item.id === lesson.id ? 'ln-step-now' : completedLessonIds.has(item.id) ? 'ln-step-done' : ''} />)}
                    </span>
                    <span>Lesson {place} of {stageLessons.length}</span>
                  </p>
                );
              })()}
              <h1>{isModesPage ? 'Speed test' : lesson.title}</h1>
            </div>
            {isLearningPage && startedAt !== null && !isComplete && <div className="ln-tools ln-now">
              <p>
                {beginnerPracticeMode === 'time' ? <><b>{remainingSeconds}</b> {remainingSeconds === 1 ? 'second' : 'seconds'} left</>
                  : beginnerPracticeMode === 'words' ? <><b>{wordsDone}</b> of {beginnerWordCount} words</>
                    : <><b>{Math.floor(input.length / runText.length * 100)}</b>% done</>}
              </p>
              <button type="button" className="ln-icon" onClick={() => resetPractice()} aria-label="Restart lesson" title="Restart lesson"><RotateCcw size={16} /></button>
            </div>}
            {isLearningPage && (startedAt === null || isComplete) && <div className="ln-tools">
              <details className="ln-settings" onClick={(event) => {
                // A length or new text finishes the choice; switching mode keeps the menu open.
                if ((event.target as HTMLElement).closest('.beginner-run-options button, .ln-new-text')) event.currentTarget.open = false;
              }}>
                <summary>{beginnerPracticeMode === 'lesson' ? <BookOpen size={14} aria-hidden="true" /> : beginnerPracticeMode === 'words' ? <Type size={14} aria-hidden="true" /> : <Clock3 size={14} aria-hidden="true" />}{beginnerPracticeMode === 'lesson' ? 'Full lesson' : beginnerPracticeMode === 'words' ? `${beginnerWordCount} words` : timeLimitSeconds < 60 ? `${timeLimitSeconds} seconds` : `${timeLimitSeconds / 60} min`}<ChevronDown size={14} aria-hidden="true" /></summary>
                <section className="beginner-run-controls" aria-label="Beginner practice mode">
            <div className="beginner-run-modes" role="group" aria-label="Practice mode">
              {(['time', 'lesson', 'words'] as const).map((mode) => (
                <button key={mode} className={beginnerPracticeMode === mode ? 'beginner-run-mode beginner-run-mode-active' : 'beginner-run-mode'} aria-pressed={beginnerPracticeMode === mode} onClick={() => {
                  setBeginnerPracticeMode(mode);
                  resetPractice(selectedId, false, false);
                }}>
                  {mode === 'lesson' ? <BookOpen size={14} /> : mode === 'time' ? <Clock3 size={14} /> : <Type size={14} />}{mode === 'lesson' ? 'Full lesson' : mode === 'time' ? 'Timed' : 'Words'}
                </button>
              ))}
            </div>
            {beginnerPracticeMode === 'time' && <div className="beginner-run-options" role="group" aria-label="Time limit">
              <span className="setting-label">Duration</span>
              {([10, 30, 60, 120] as const).map((seconds) => <button key={seconds} className={timeLimitSeconds === seconds ? 'segment-active' : ''} aria-pressed={timeLimitSeconds === seconds} onClick={() => { setTimeLimitSeconds(seconds); resetPractice(selectedId, false, false); }}>{seconds < 60 ? `${seconds}s` : `${seconds / 60} min`}</button>)}
            </div>}
            {beginnerPracticeMode === 'words' && <div className="beginner-run-options" role="group" aria-label="Word target">
              <span className="setting-label">Word count</span>
              {([10, 50, 100] as const).map((count) => <button key={count} className={beginnerWordCount === count ? 'segment-active' : ''} aria-pressed={beginnerWordCount === count} onClick={() => { setBeginnerWordCount(count); resetPractice(selectedId, false, false); }}>{count}</button>)}
            </div>}
                  {beginnerPracticeMode === 'lesson' && <p className="ln-settings-hint">Type the whole lesson once, at your own pace.</p>}
                  <button type="button" className="ln-new-text" onClick={startNewLessonSentence}><Shuffle size={14} /> New text</button>
                </section>
              </details>
              <div className="ln-nav" role="group" aria-label="Lesson">
                {lesson.number > 1 && <button type="button" className="ln-icon" aria-label="Previous lesson" title={`Previous: ${lessons[lesson.number - 2].title}`} onClick={() => selectLesson(lessons[lesson.number - 2].id)}><ArrowLeft size={16} /></button>}
                {lesson.number < lessons.length && <button type="button" title={`Next: ${lessons[lesson.number].title}`} onClick={() => selectLesson(lessons[lesson.number].id)}>Next lesson <ArrowRight size={16} /></button>}
              </div>
            </div>}
          </section>}

          {isGameZone ? (
            <GameZone
              playerName={user?.name ?? 'Guest'}
              token={token}
              country={user?.country ?? null}
              raceStats={stats?.raceStats ?? null}
              averageWpm={stats?.averageWpm ?? 0}
              online={online}
              timeNote={token ? timeNote(stats?.typingWeek ?? [], stats?.dailyMinutes ?? DEFAULT_GOAL_MINUTES) : ''}
              onRaceSaved={refreshAccountData}
            />
          ) : isLeaguePage ? (
            <LeaguePage user={user} token={token} />
          ) : isDailyPage ? (
            <DailyPage user={user} token={token} onSaved={refreshAccountData} />
          ) : isAdminPage ? (
            <AdminPage user={user} token={token} />
          ) : isLeaderboardPage ? (
            <LeaderboardPage user={user} token={token} />
          ) : profileUsername ? (
            <PublicProfilePage username={profileUsername} user={user} />
          ) : challengeCode ? (
            <ChallengePage code={challengeCode} user={user} token={token} onSaved={refreshAccountData} />
          ) : isStatsPage ? (
            <TotalStats user={user} token={token} stats={stats} sessions={sessions} onSelectLesson={selectLesson} onCountryChange={onCountryChange} onUsernameChange={onUsernameChange} onGoalChange={changeDailyMinutes} />
          ) : (
          <>
          {isModesPage && !isComplete && <div className="speed-room">{/* A click here keeps the cursor in the test, so nothing around the text changes. */}
            <section className="speed-bar" aria-label="Test settings" onMouseDown={(event) => { if (!(event.target instanceof HTMLInputElement)) event.preventDefault(); }}>
            <div role="group" aria-label="Test type">
              {(['time', 'words', 'quote'] as const).map((mode) => <button type="button" key={mode} data-label={mode} aria-pressed={typingMode === mode} onClick={() => { setTypingMode(mode); resetPractice(selectedId, false, false); }}>{mode}</button>)}
            </div>
            {typingMode === 'time' && <div role="group" aria-label="Time">
              {([15, 30, 60, 120] as const).map((seconds) => <button type="button" key={seconds} data-label={seconds < 60 ? `${seconds}s` : `${seconds / 60} min`} aria-pressed={timeLimitSeconds === seconds} aria-label={`${seconds} seconds`} onClick={() => { setTimeLimitSeconds(seconds); resetPractice(selectedId, false, false); }}>{seconds < 60 ? `${seconds}s` : `${seconds / 60} min`}</button>)}
            </div>}
            {typingMode === 'words' && <div role="group" aria-label="Number of words">
              {['10', '25', '50', '100'].map((count) => <button type="button" key={count} data-label={count} aria-pressed={wordPreset === count} onClick={() => { setWordPreset(count); setCustomWordCount(count); resetPractice(selectedId, false, false); }}>{count}</button>)}
              {/* Picking Custom turns the button into the box, so the bar stays on one line. */}
              {wordPreset === 'custom'
                ? <input type="number" min="1" max="500" aria-label="Your own number of words" autoFocus value={customWordCount} onChange={(event) => { setCustomWordCount(event.target.value); resetPractice(selectedId, false, false); }} />
                : <button type="button" data-label="custom" aria-pressed={false} onClick={() => { setWordPreset('custom'); resetPractice(selectedId, false, false); }}>custom</button>}
            </div>}
            {typingMode === 'quote' && <div role="group" aria-label="Quote length">
              {(['short', 'medium', 'long'] as const).map((length) => <button type="button" key={length} data-label={length} aria-pressed={quoteLength === length} onClick={() => { setQuoteLength(length); resetPractice(selectedId, false, false); }}>{length}</button>)}
            </div>}
            <div role="group" aria-label="Extras" className="speed-extras">
              <button type="button" data-label="@ punctuation" aria-pressed={includePunctuation} aria-label="Punctuation" title="Punctuation" onClick={() => { setIncludePunctuation(!includePunctuation); resetPractice(selectedId, false, false); }}><span>@<span> punctuation</span></span></button>
              <button type="button" data-label="# numbers" aria-pressed={includeNumbers} aria-label="Numbers" title="Numbers" onClick={() => { setIncludeNumbers(!includeNumbers); resetPractice(selectedId, false, false); }}><span>#<span> numbers</span></span></button>
              <button type="button" data-label="sound" aria-pressed={sounds} aria-label="Typing sound" title={sounds ? 'Sound on' : 'Sound off'} onClick={() => { setSounds(!sounds); setSound(!sounds); }}>sound</button>
            </div>
            <div role="group" aria-label="Level">
              {(['easy', 'medium', 'hard'] as const).map((level) => <button type="button" key={level} data-label={level} aria-pressed={difficulty === level} onClick={() => { setDifficulty(level); resetPractice(selectedId, false, false); }}>{level}</button>)}
            </div>
          </section></div>}
          <section className={`practice-board practice-board-learning ${isModesPage ? 'practice-board-modes' : ''} ${isComplete ? 'practice-board-done' : ''}`} aria-label="Typing practice">
            {isModesPage && !isComplete && <FocusHud
              running={isRunning}
              big={typingMode === 'time' ? remainingSeconds : wordsDone}
              unit={typingMode === 'time' ? 'sec' : `of ${runText.split(' ').length} words`}
              wpm={metrics.wpm}
              accuracy={metrics.accuracy}
              best={modeBest}
            />}
            <div className={`typing-stage ${isFocused ? 'typing-stage-focused' : ''} ${isComplete ? 'typing-stage-complete' : ''}`} onClick={() => textInput.current?.focus({ preventScroll: true })}>
              <div className="typing-window" ref={typingWindow} aria-hidden="true">
                <div className="typing-copy" ref={typingCopy} style={{ transform: `translateY(-${typingLineOffset}px)` }}>
                  {isModesPage && <i className="fx-caret" ref={caret} />}
                  {characterSpans}
                </div>
              </div>
              <textarea
                ref={textInput}
                className="typing-input"
                value={input}
                onChange={handleTyping}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                onKeyDown={handleTypingKey}
                aria-label="Type the displayed practice text here"
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                disabled={isComplete || (needsStart && startedAt === null)}
                rows={1}
              />
              <div className={`stage-prompt ${isModesPage || input || isFocused || (needsStart && startedAt === null) ? 'stage-prompt-hidden' : ''}`} aria-hidden={Boolean(input || isFocused || (needsStart && startedAt === null))}>
                <span className="prompt-key">A</span><span>Start typing to begin</span><ArrowDownRight size={15} />
              </div>
            </div>
            {isLearningPage && !isComplete && (() => {
              const best = user ? lessonBests.get(lesson.id) ?? 0 : guestBest((run) => run.lessonId === lesson.id);
              const length = beginnerPracticeMode === 'time' ? (timeLimitSeconds < 60 ? `${timeLimitSeconds} seconds` : `${timeLimitSeconds / 60} ${timeLimitSeconds === 60 ? 'minute' : 'minutes'}`) : beginnerPracticeMode === 'words' ? `${beginnerWordCount} words` : 'The whole lesson';
              // One row under the text, always the same height: Start, then the countdown, then the next key.
              return (
                <div className="ln-act">
                  {startedAt !== null ? <KeyInstruction character={runText[input.length] ?? ''} /> : countdownSeconds !== null ? (
                    <>
                      <strong className="ln-count" role="timer" aria-live="polite">{countdownSeconds}</strong>
                      <p>Get ready, fingers on the home row.</p>
                      <button type="button" className="ln-cancel" onClick={() => resetPractice(selectedId, false, false)}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="ln-go" onClick={startModePractice}>Start <kbd>Enter</kbd></button>
                      <p>{length}, aim for <b>90% accuracy</b>.{best > 0 && <> Your best is <b>{Math.round(best)} wpm</b>.</>}</p>
                    </>
                  )}
                </div>
              );
            })()}
            {isModesPage && !isComplete && <FocusHint running={isRunning} onNewText={() => { startNewSentence(); textInput.current?.focus({ preventScroll: true }); }} onRestart={() => resetPractice()} />}
            {isComplete && <LessonResults
              seconds={elapsedSeconds}
              testName={!isModesPage ? undefined : `${typingMode === 'time' ? (timeLimitSeconds < 60 ? `${timeLimitSeconds} seconds` : `${timeLimitSeconds / 60} ${timeLimitSeconds === 60 ? 'minute' : 'minutes'}`)
                : typingMode === 'words' ? `${selectedWordCount} words` : `${quoteLength[0].toUpperCase()}${quoteLength.slice(1)} quote`} · ${difficulty[0].toUpperCase()}${difficulty.slice(1)}`}
              timed={isTimedMode}
              previousBest={!user
                ? guestBest((run) => isModesPage
                  ? !run.lessonId.startsWith('lesson-') && run.mode === typingMode && (typingMode === 'time' ? run.timeLimitSeconds === timeLimitSeconds : typingMode === 'words' ? run.wordCount === selectedWordCount : false)
                  : run.lessonId === lesson.id)
                : isModesPage
                  ? typingMode === 'quote' ? 0 : stats?.modeRecords.find((record) => record.mode === typingMode && record.target === (typingMode === 'time' ? timeLimitSeconds : selectedWordCount))?.bestWpm ?? 0
                  : lessonBests.get(lesson.id) ?? 0}
              lastWpm={(user ? sessions : [...getGuestRuns()].reverse()).find((run) => isModesPage
                ? !run.lessonId.startsWith('lesson-') && run.mode === typingMode && (typingMode === 'time' ? run.timeLimitSeconds === timeLimitSeconds : typingMode === 'words' ? run.wordCount === selectedWordCount : true)
                : run.lessonId === lesson.id)?.wpm ?? 0}
              totalXp={user && stats ? stats.totalXp : null}
              lesson={isModesPage ? null : lesson}
              metrics={metrics}
              keyStats={calculateKeyStats(runText, input)}
              earnedXp={earnedXp}
              timeNote={runTimeNote}
              saveMessage={saveMessage}
              signedIn={Boolean(user)}
              onRetry={() => resetPractice()}
              onNext={isModesPage ? () => startNewSentence() : advanceLesson}
              onSelectLesson={selectLesson}
              onShare={isModesPage && metrics.typedCharacters > 0 ? () => setSharingRun(true) : undefined}
              replay={isModesPage && metrics.typedCharacters > 0 ? replay : null}
            />}
            {sharingRun && (
              <ShareDialog
                name={user?.name ?? 'A KeyRush typist'}
                country={user?.country ?? null}
                wpm={metrics.wpm}
                accuracy={metrics.accuracy}
                label={typingMode === 'time' ? `${timeLimitSeconds} second test` : typingMode === 'words' ? `${selectedWordCount} word test` : 'Quote test'}
                token={token}
                rankedSeconds={typingMode === 'time' && [15, 30, 60].includes(timeLimitSeconds) ? timeLimitSeconds : undefined}
                createLink={async () => {
                  const run = buildChallengeRun(runText, input.length, runSamples.current);
                  if (!run) throw new Error('Run too short to race');
                  const { challenge } = await createChallenge(token, { name: user?.name, source: 'test', passage: run.passage, wpm: metrics.wpm, accuracy: metrics.accuracy, timeline: run.timeline });
                  return `${window.location.origin}/challenge/${challenge.code}`;
                }}
                onClose={() => setSharingRun(false)}
              />
            )}
            <div className="board-progress"><span style={{ width: `${isTimedMode ? ((timeLimitSeconds - remainingSeconds) / timeLimitSeconds) * 100 : (input.length / runText.length) * 100}%` }} /></div>
          </section>
          {isLearningPage && !isComplete && (
            <KeyboardGuide character={runText[input.length] ?? ''} showNumbers={/\d/.test(runText)} lessonKeys={lessonKeys} newKeys={newLessonKeys} resting={startedAt === null} />
          )}


          {isModesPage && !isComplete && <FirstSteps stats={stats} signedIn={Boolean(user)} onType={() => { textInput.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
          {isModesPage && !isComplete && <FocusStats stats={stats} signedIn={Boolean(user)} mode={typingMode} target={typingMode === 'time' ? timeLimitSeconds : selectedWordCount} />}
          {!isLearningPage && (
            <div className="below">
              {isModesPage && !isComplete && replay && <RunReplay replay={replay} />}
              <RecentRuns sessions={sessions} signedIn={Boolean(user)} />
            </div>
          )}
          </>
          )}
        </div>
      </main>
      <MobileNav user={user} online={online} dailyPending={dailyPending} onSignOut={onSignOut} />
    </div>
  );
}

const PROGRESS_TABS = [{ id: 'time', label: 'Typing time' }, { id: 'overview', label: 'Overview' }, { id: 'races', label: 'Races' }] as const;

function TotalStats({ user, token, stats, sessions, onSelectLesson, onCountryChange, onUsernameChange, onGoalChange }: {
  onGoalChange: (minutes: number) => Promise<boolean>;
  user: Account | null;
  token: string;
  onCountryChange: (country: string) => void;
  onUsernameChange: (username: string) => Promise<string | null>;
  stats: UserStats | null;
  sessions: SavedSession[];
  onSelectLesson: (lessonId: string) => void;
}) {
  const [query] = useSearchParams();
  const tab = PROGRESS_TABS.find(({ id }) => id === query.get('tab'))?.id ?? 'time';
  if (!user) {
    return (
      <section className="stats-signin">
        <BarChart3 size={25} />
        <div><h2>Your full practice history belongs to you.</h2><p>Sign in to see your personal bests, streaks, race wins and weak keys.</p></div>
        <Link to="/login" className="primary-button">Sign in <ArrowRight size={16} /></Link>
      </section>
    );
  }

  const activityWeeks = buildActivityGrid(stats?.activityDays ?? [], new Date(`${localDay()}T00:00:00.000Z`));
  const activeDays = (stats?.activityDays ?? []).filter(({ runs }) => runs > 0).length;
  const yearRuns = (stats?.activityDays ?? []).reduce((total, day) => total + day.runs, 0);
  const weakestKey = (stats?.keyStats ?? [])
    .filter(({ attempts, mistakes }) => attempts >= 20 && mistakes >= 3 && mistakes / attempts >= .05)
    .sort((left, right) => right.mistakes / right.attempts - left.mistakes / left.attempts)[0];
  const recommendedLesson = weakestKey ? recommendLessonForKey(weakestKey.key, lessons) : undefined;
  const timeRecords = buildModeRecords(stats?.modeRecords ?? [], 'time', [15, 30, 60, 120]);
  const wordRecords = buildModeRecords(stats?.modeRecords ?? [], 'words', [10, 25, 50, 100]);
  const hasRuns = Boolean(stats?.gamesPlayed);
  const monthOf = (week: (typeof activityWeeks)[number]) => new Date(`${week[0].date}T00:00:00.000Z`);
  const activityMonths = activityWeeks.map((week, index) => {
    const month = monthOf(week);
    // The year can start on the last weeks of a month, too few to fit its name before the next one.
    const starts = index === 0
      ? activityWeeks.slice(1, 3).every((next) => monthOf(next).getUTCMonth() === month.getUTCMonth())
      : month.getUTCMonth() !== monthOf(activityWeeks[index - 1]).getUTCMonth();
    return starts ? month.toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' }) : '';
  });
  const raceStats = stats?.raceStats;
  const lessonsDone = stats?.lessonsCompleted ?? 0;

  return (
    <div className="stats-page pg">
      <ProfileHero user={user} stats={stats} onCountryChange={onCountryChange} onUsernameChange={onUsernameChange} />
      <div className="pg-records">
        <Rankings token={token} country={user.country ?? null} refreshKey={stats?.gamesPlayed ?? 0} />
        {hasRuns && <PersonalBests time={timeRecords} words={wordRecords} />}
      </div>

      {hasRuns && <section className="pg-card" aria-labelledby="pg-activity-title">
        <div className="pg-card-head">
          <h2 id="pg-activity-title">Activity</h2>
          <span>{yearRuns} {yearRuns === 1 ? 'run' : 'runs'} on {activeDays} {activeDays === 1 ? 'day' : 'days'} in the last year</span>
        </div>
        <div className="activity-scroll">
          <div className="activity-months" aria-hidden="true">
            <span className="activity-day-label-spacer" />
            <div className="activity-week-labels" style={{ gridTemplateColumns: `repeat(${activityWeeks.length}, minmax(0, 1fr))` }}>
              {activityMonths.map((month, index) => month && <span key={`month-${index}`} style={{ gridColumnStart: index + 1 }}>{month}</span>)}
            </div>
          </div>
          <div className="activity-body">
            <div className="activity-day-labels" aria-hidden="true"><span>Sun</span><span /><span>Tue</span><span /><span>Thu</span><span /><span>Sat</span></div>
            <div className="activity-weeks" role="img" aria-label={`Practice activity for the last year: ${activeDays} active days`} style={{ gridTemplateColumns: `repeat(${activityWeeks.length}, minmax(0, 1fr))` }}>
              {activityWeeks.map((week, weekIndex) => (
                <div className="activity-week" key={`week-${weekIndex}`}>
                  {week.map((day) => <span className={`activity-cell activity-level-${day.level}`} key={day.date} title={`${day.date}: ${day.runs} ${day.runs === 1 ? 'run' : 'runs'}`} />)}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="activity-legend"><span>Less</span>{[0, 1, 2, 3, 4].map((level) => <i key={level} className={`activity-cell activity-level-${level}`} />)}<span>More</span></div>
      </section>}

      <nav className="pg-tabs" aria-label="Progress sections">
        {PROGRESS_TABS.map(({ id, label }) => <Link key={id} to={id === 'time' ? '/stats' : `/stats?tab=${id}`} replace aria-current={tab === id ? 'page' : undefined}>{label}</Link>)}
      </nav>
      <div className="pg-panel">
      {tab === 'time' && stats?.typingWeek && <DailyTime week={stats.typingWeek} goal={stats.dailyMinutes} streak={stats.currentStreak} onGoalChange={onGoalChange} />}
      {tab === 'overview' && <>
      <div className="pg-split">
        <section className="pg-card" aria-labelledby="pg-speed-title">
          <div className="pg-card-head"><h2 id="pg-speed-title">Your speed</h2><span>Speed tests and races</span></div>
          <SpeedChart sessions={sessions} />
        </section>
        <div className="pg-side">
          <section className="pg-card sp-focus" aria-labelledby="pg-focus-title">
            <div className="pg-card-head"><h2 id="pg-focus-title">Next focus</h2></div>
            {weakestKey && recommendedLesson ? (
              <>
                <div className="sp-key">
                  <kbd>{weakestKey.key === ' ' ? 'Space' : weakestKey.key}</kbd>
                  <div>
                    <strong>{Math.round((1 - weakestKey.mistakes / weakestKey.attempts) * 100)}% accurate</strong>
                    <span className="pg-bar"><span style={{ width: `${(1 - weakestKey.mistakes / weakestKey.attempts) * 100}%` }} /></span>
                    <small>{weakestKey.mistakes} misses in {weakestKey.attempts} presses</small>
                  </div>
                </div>
                <button className="sp-drill" onClick={() => onSelectLesson(recommendedLesson.id)}>Drill it: {recommendedLesson.title} <ArrowRight size={14} /></button>
              </>
            ) : (
              <p className="pg-muted">No weak key stands out right now. Keep typing and we’ll flag one as soon as it does.</p>
            )}
          </section>
          <Link to="/learn" className="pg-card sp-lessons" aria-labelledby="pg-lessons-title">
            <span className="sp-lessons-head"><strong id="pg-lessons-title">Lessons</strong><span>{lessonsDone} / {lessons.length}</span></span>
            <span className="sp-steps" aria-hidden="true">{lessons.map((item, index) => <i key={item.id} className={index < lessonsDone ? 'sp-step-done' : ''} />)}</span>
            <span className="sp-lessons-go">{lessonsDone ? 'Continue learning' : 'Start the first lesson'} <ArrowRight size={14} /></span>
          </Link>
          <SpeedGoal stats={stats} />
        </div>
      </div>

      <Achievements stats={stats} />
      </>}
      {tab === 'races' && <>
      <section className="pg-card" aria-labelledby="pg-race-title">
        <div className="pg-card-head">
          <h2 id="pg-race-title">Races</h2>
          <Link to="/game-zone" className="lobby-record-link">Race now <ArrowRight size={14} /></Link>
        </div>
        {raceStats && raceStats.races > 0 ? (
          <>
            <div className="pg-race-strip">
              <div className="pg-race-wins"><strong><Trophy size={17} aria-hidden="true" />{raceStats.wins}</strong><span>{raceStats.wins === 1 ? 'win' : 'wins'}</span></div>
              <div><strong>{winRate(raceStats)}%</strong><span>win rate</span></div>
              <div><strong>{raceStats.races}</strong><span>races</span></div>
              <div><strong>{raceStats.podiums}</strong><span>top 3 finishes</span></div>
              <div><strong>{raceStats.averagePlace ? raceStats.averagePlace.toFixed(1) : '–'}</strong><span>average place</span></div>
              <div><strong>{raceStats.currentWinStreak}</strong><span>win streak (best {raceStats.bestWinStreak})</span></div>
              <div><strong>{Math.round(raceStats.bestWpm)}</strong><span>best race WPM</span></div>
            </div>
            <MatchList matches={raceStats.recent} limit={10} />
          </>
        ) : (
          <p className="pg-muted">No races yet. Race other typists online and your wins and matches will show up here.</p>
        )}
      </section>
      </>}
      </div>
    </div>
  );
}

