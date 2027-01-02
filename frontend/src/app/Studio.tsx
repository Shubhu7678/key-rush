import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ListOrdered, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Account, ProfileChanges } from '../api';
import { PageSkeleton } from '../components/Loading';
import DailyGoal from '../features/daily/DailyGoal';
import LessonPath from '../features/lessons/LessonPath';
import { lessons } from '../features/lessons/lessons';
import PracticeHeading from '../features/practice/PracticeHeading';
import { usePractice } from '../features/practice/usePractice';
import CompeteTabs, { isCompetePath } from '../features/rankings/CompeteTabs';
import type { Theme } from '../hooks/useTheme';
import { getGuestRuns } from '../lib/guestRuns';
import MobileLinks from './MobileLinks';
import MobileNav from './MobileNav';
import Sidebar, { useCollapsed } from './Sidebar';
import StudioPage, { useSound } from './StudioPage';
import TopBar from './TopBar';
import { isPractice, isRankings, readRoute } from './studioRoute';
import { readToday } from './today';
import { useMenu } from './useMenu';
import { useProgress } from './useProgress';
import { t, tx } from '../lib/i18n';

/** Each new page fades up. Restarted by hand, because keying the element would remount the page. */
function usePageFade(pathname: string) {
  const page = useRef<HTMLDivElement>(null);
  const shownPath = useRef('');
  useLayoutEffect(() => {
    // Between the rankings tabs only the part under them changes, so the page holds still.
    const sameTabs = isCompetePath(shownPath.current) && isCompetePath(pathname);
    shownPath.current = pathname;
    if (sameTabs || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    page.current?.animate?.([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 280, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }, [pathname]);
  return page;
}

interface StudioProps {
  user: Account | null;
  token: string;
  online: number | null;
  onSignOut: () => void;
  onCountryChange: (country: string) => void;
  /** Returns what went wrong, or null. */
  onProfileChange: (changes: ProfileChanges) => Promise<string | null>;
  theme: Theme;
  onToggleTheme: () => void;
}

/** Everything with the menu around it: the sidebar, the top bar and the page the address asks for. */
export default function Studio({ user, token, online, onSignOut, onCountryChange, onProfileChange, theme, onToggleTheme }: StudioProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { page, code } = readRoute(pathname);
  const isWide = !isPractice(page);
  const isTest = page === 'test';
  const isLearning = page === 'learn';
  const pageRef = usePageFade(pathname);
  const [panelOpen, setPanelOpen] = useState(false);
  const [collapsed, toggleCollapsed] = useCollapsed();
  const [sound, changeSound] = useSound();

  const progress = useProgress(token, page === 'progress');
  const { stats, sessions, guestSaves } = progress;
  const practice = usePractice({ user, token, page, progress, onPanelClose: () => setPanelOpen(false) });
  const lessonsDone = practice.lessonProgress.done.size;

  // Read once per page or finished run, not on every keystroke.
  const guestRuns = useMemo(() => (user ? [] : getGuestRuns()), [user, practice.isComplete, guestSaves, pathname]);
  const today = useMemo(() => readToday(Boolean(user), stats, guestRuns), [user, stats, guestRuns]);
  const utcToday = new Date().toISOString().slice(0, 10);
  const playedDaily = user
    ? Boolean(stats?.dailyDoneToday) || sessions.some((session) => session.mode === 'daily' && session.createdAt.slice(0, 10) === utcToday)
    : guestRuns.some((run) => run.dailyDate === utcToday);
  const menu = useMenu({ user, token, stats, page, guestRuns: guestRuns.length, playedDaily });

  const lessonsButton = isLearning && (
    <button className="mobile-menu-button icon-button" onClick={() => setPanelOpen((open) => !open)} aria-label={panelOpen ? t('Close lessons') : t('Open lessons')}>
      {panelOpen ? <X size={16} /> : <ListOrdered size={16} />} {t('Lessons')}
    </button>
  );
  // Guests see it after their first run.
  const goal = today && (user || today.seconds > 0) && (
    <DailyGoal
      week={today.days}
      minutes={today.minutes}
      best={stats?.bestDay}
      streak={today.streak}
      onGoalChange={user ? (minutes) => void progress.changeDailyMinutes(minutes) : undefined}
      onStart={(seconds) => {
        practice.prepare({ mode: 'time', seconds });
        if (!isTest) navigate('/');
        practice.reset();
      }}
    />
  );

  return (
    <div className={`app-shell ${collapsed ? 'nav-collapsed' : ''} ${practice.isRunning ? 'fx-running' : ''}`}>
      <Sidebar user={user} stats={stats} page={page} menu={menu} today={today} lessonsDone={lessonsDone} guestRuns={guestRuns.length} collapsed={collapsed} onCollapse={toggleCollapsed} onSignOut={onSignOut} />
      {!isWide && (
        <aside className={`lesson-panel ${isTest ? 'lesson-panel-modes' : ''} ${panelOpen ? 'lesson-panel-open' : ''}`}>
          <MobileLinks page={page} isAdmin={Boolean(user?.isAdmin)} onOpen={setPanelOpen} />
          <div className="lesson-panel-heading">
            <div><span className="lesson-panel-kicker">{isTest ? t('TYPING MODES') : t('BEGINNER LEARNING')}</span><strong>{isTest ? t('Practice setup') : t('Your path')}</strong></div>
            {isTest ? <span className="lesson-panel-total">{t('03 MODES')}</span> : <span className="np-count">{tx('{0} of {1} lessons', <b>{lessonsDone}</b>, lessons.length)}</span>}
          </div>
          {isLearning && <LessonPath practice={practice} />}
        </aside>
      )}
      {isWide && panelOpen && (
        <aside className="mobile-nav-panel"><MobileLinks page={page} isAdmin={Boolean(user?.isAdmin)} onOpen={setPanelOpen} /></aside>
      )}
      {panelOpen && <button className="mobile-backdrop" onClick={() => setPanelOpen(false)} aria-label={t('Close menu')} />}

      <main className={`studio-main ${isWide ? 'studio-main-stats' : ''} ${isTest ? 'studio-main-modes' : ''}`}>
        <TopBar user={user} token={token} stats={stats} page={page} online={online} today={today} dailyPending={menu.dailyPending} theme={theme} onToggleTheme={onToggleTheme} onSignOut={onSignOut} lessonsButton={lessonsButton} goal={goal} />
        <div ref={pageRef} className={`studio-content ${page === 'progress' ? 'studio-content-stats' : ''} ${isTest ? 'studio-content-modes' : ''}`}>
          {!isWide && <PracticeHeading practice={practice} />}
          {isRankings(page) && <CompeteTabs friendsWaiting={menu.friendsWaiting} />}
          <Suspense fallback={<div className="game-zone"><PageSkeleton shape="table" label={t('Opening the page')} /></div>}>
            <StudioPage page={page} code={code} user={user} token={token} online={online} progress={progress} practice={practice} menu={menu} sound={sound} onSound={changeSound} onSignOut={onSignOut} onCountryChange={onCountryChange} onProfileChange={onProfileChange} />
          </Suspense>
        </div>
      </main>
      <MobileNav user={user} online={online} menu={menu} onSignOut={onSignOut} />
    </div>
  );
}
