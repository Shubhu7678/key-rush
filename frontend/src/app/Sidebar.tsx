import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Check, Flame, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Account, UserStats } from '../api';
import Logo from '../components/Logo';
import { lessons } from '../features/lessons/lessons';
import AccountCard from './AccountCard';
import { DailyIcon, DashboardIcon, ExamIcon, LeaderboardIcon, LearnIcon, ProgressIcon, RaceIcon, SpeedIcon } from './NavIcons';
import { isRankings, type PageName } from './studioRoute';
import type { Today } from './today';
import type { Menu } from './useMenu';

const COLLAPSED_KEY = 'keyrush-nav-collapsed';

/** The sidebar can be folded to its icons, which this browser remembers. */
export function useCollapsed() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1');
  useEffect(() => { localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0'); }, [collapsed]);
  return [collapsed, () => setCollapsed((value) => !value)] as const;
}

interface NavLinkProps {
  to: string;
  text: string;
  icon: ComponentType;
  active: boolean;
  /** Read out instead of the text, when there is more to say. */
  label?: string;
  title?: string;
  /** Lit, but not the very page this link opens. */
  nearby?: boolean;
  children?: ReactNode;
}

function NavLink({ to, text, icon: Icon, active, label = text, title = text, nearby = false, children }: NavLinkProps) {
  return (
    <Link className={`primary-nav-link ${active || nearby ? 'primary-nav-link-active' : ''}`} to={to} aria-label={label} aria-current={active ? 'page' : undefined} title={title}>
      <Icon /><span className="nav-copy">{text}</span>
      {children}
    </Link>
  );
}

/** The streak, with one bar for each of the last seven days. */
function WeekStrip({ today, signedIn }: { today: Today; signedIn: boolean }) {
  const { streak, week, share, label } = today;
  return (
    <Link className="side-week" to={signedIn ? '/stats' : '/'} title={`${streak} day streak`} aria-label={`${streak} day streak. Typing time: ${label}`}>
      <span className="side-week-head">
        <Flame size={16} aria-hidden="true" />
        <b>{streak > 0 ? <>{streak}<span> day streak</span></> : <span>Start a streak</span>}</b>
      </span>
      <span className="side-week-days" aria-hidden="true">
        {week.map((day, index) => {
          const isToday = index === week.length - 1;
          const fill = isToday ? share : day.played ? 1 : 0;
          return <span key={index} className={isToday ? 'side-week-today' : ''}><i><i style={{ width: `${fill * 100}%` }} /></i>{day.letter}</span>;
        })}
      </span>
    </Link>
  );
}

interface SidebarProps {
  user: Account | null;
  stats: UserStats | null;
  page: PageName;
  menu: Menu;
  today: Today | null;
  lessonsDone: number;
  guestRuns: number;
  collapsed: boolean;
  onCollapse: () => void;
  onSignOut: () => void;
}

export default function Sidebar({ user, stats, page, menu, today, lessonsDone, guestRuns, collapsed, onCollapse, onSignOut }: SidebarProps) {
  const { friendsWaiting, newProblem, dailyPending, dailyDone } = menu;
  const raceWins = stats?.raceStats?.wins ?? 0;
  /** A first-time visitor's four items need no titles; two groups do. */
  const hasGroups = menu.showRankings || menu.showProgress || Boolean(user?.isAdmin);
  const collapseLabel = collapsed ? 'Expand menu' : 'Collapse menu';

  const play = {
    learn: (
      <NavLink key="learn" to="/learn" text="Learn to type" icon={LearnIcon} active={page === 'learn'}>
        {lessonsDone > 0 && <span className="nav-meta">{lessonsDone} of {lessons.length}</span>}
      </NavLink>
    ),
    test: <NavLink key="test" to="/" text="Speed test" icon={SpeedIcon} active={page === 'test'} />,
    race: (
      <NavLink key="race" to="/game-zone" text="Race online" icon={RaceIcon} active={page === 'race'} nearby={page === 'room'}>
        {raceWins > 0 && <span className="nav-meta" title={`${raceWins} races won`}>{raceWins} {raceWins === 1 ? 'win' : 'wins'}</span>}
      </NavLink>
    ),
    daily: (
      <NavLink key="daily" to="/daily" text="Daily challenge" icon={DailyIcon} active={page === 'daily'} title="Daily challenge" label={dailyDone ? 'Daily challenge, done today' : dailyPending ? 'Daily challenge, waiting for you' : undefined}>
        {dailyPending && <span className="nav-wait" title="Today’s challenge is waiting" />}
        {dailyDone && <Check className="nav-done" size={16} aria-hidden="true" />}
      </NavLink>
    ),
  };
  const order = menu.dailyFirst ? ['daily', 'test', 'learn', 'race'] as const : ['test', 'race', 'learn', 'daily'] as const;

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <Link className="brand" to="/" aria-label="KeyRush home">
          <span className="brand-mark"><Logo size={36} /></span>
          <span className="brand-text"><span className="brand-name">KeyRush<span className="brand-period">.</span></span></span>
        </Link>
        <button type="button" className="nav-toggle" onClick={onCollapse} aria-label={collapseLabel} aria-pressed={collapsed} title={collapseLabel}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
      <div className="sidebar-scroll">
        <nav className="primary-nav" aria-label="Main navigation">
          {hasGroups && <p className="nav-group-title">Play</p>}
          {order.map((name) => play[name])}
          {menu.exam && <NavLink to="/exam" text="Exam practice" icon={ExamIcon} active={page === 'exam'} />}
          {hasGroups && <p className="nav-group-title">You</p>}
          {menu.showRankings && (
            <NavLink to="/leaderboard" text="Rankings" icon={LeaderboardIcon} active={isRankings(page)} label={friendsWaiting ? `Rankings, ${friendsWaiting} waiting to be friends` : undefined} title="Rankings: leaderboard, weekly league and friends">
              {friendsWaiting > 0 && <span className="nav-new" title="Waiting to be friends">{friendsWaiting}</span>}
            </NavLink>
          )}
          {menu.showProgress && <NavLink to="/stats" text="My progress" icon={ProgressIcon} active={page === 'progress'} />}
          {user?.isAdmin && (
            <NavLink to="/admin" text="Dashboard" icon={DashboardIcon} active={page === 'admin'} label={newProblem ? 'Admin dashboard, a new problem' : 'Admin dashboard'} title="Admin dashboard">
              {newProblem && <span className="nav-wait" title="Something broke. See Problems." />}
            </NavLink>
          )}
        </nav>
      </div>
      <div className="sidebar-bottom">
        {today && (user || today.week.some((day) => day.played)) && <WeekStrip today={today} signedIn={Boolean(user)} />}
        <AccountCard user={user} stats={stats} guestRuns={guestRuns} onSettings={page === 'settings'} onSignOut={onSignOut} />
      </div>
    </aside>
  );
}
