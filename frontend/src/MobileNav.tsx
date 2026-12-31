import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Ellipsis, LogOut, UserRound } from 'lucide-react';
import { DailyIcon, DashboardIcon, ExamIcon, LeaderboardIcon, LearnIcon, ProgressIcon, RaceIcon, SettingsIcon, SpeedIcon } from './NavIcons';
import type { Account } from './api';
import { isCompetePath } from './CompeteTabs';

const learn = { to: '/learn', label: 'Learn', icon: LearnIcon };
const test = { to: '/', label: 'Test', icon: SpeedIcon };
const daily = { to: '/daily', label: 'Daily', icon: DailyIcon };
const race = { to: '/game-zone', label: 'Race', icon: RaceIcon };

/** Phone navigation: a bottom tab bar, with everything else in a sheet. */
export default function MobileNav({ user, dailyPending, online, friendsWaiting, examMenu, showCompete, showProgress, dailyFirst, onSignOut }: { /** Today's challenge is still waiting, so it leads, as in the side menu. */ dailyFirst: boolean; examMenu: boolean; showCompete: boolean; showProgress: boolean; user: Account | null; friendsWaiting: number; online: number | null; dailyPending: boolean; onSignOut: () => void }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  const more = [
    ...(showCompete ? [{ to: '/leaderboard', label: friendsWaiting ? `Rankings (${friendsWaiting} friend ${friendsWaiting === 1 ? 'request' : 'requests'})` : 'Rankings', icon: LeaderboardIcon }] : []),
    ...(examMenu ? [{ to: '/exam', label: 'Exam practice', icon: ExamIcon }] : []),
    ...(showProgress ? [{ to: '/stats', label: 'My progress', icon: ProgressIcon }] : []),
    ...(user?.username ? [{ to: `/u/${user.username}`, label: 'My profile', icon: UserRound }] : []),
    { to: '/settings', label: 'Settings', icon: SettingsIcon },
    ...(user?.isAdmin ? [{ to: '/admin', label: 'Admin dashboard', icon: DashboardIcon }] : []),
  ];
  const isActive = (to: string) => pathname === to || (to === '/leaderboard' && isCompetePath(pathname));
  const inMore = more.some((item) => isActive(item.to));

  return (
    <>
      {open && (
        <>
          <button type="button" className="sheet-backdrop" onClick={() => setOpen(false)} aria-label="Close menu" />
          <div className="sheet" id="more-sheet" role="dialog" aria-label="More">
            <p className="sheet-who">
              <strong>{user?.name ?? 'Playing as guest'}</strong>
              <span>{user ? 'Signed in' : 'Sign up to keep your scores and streaks.'}</span>
            </p>
            <nav aria-label="More pages">
              {online !== null && online > 1 && (
                <Link to="/game-zone#online" onClick={() => setOpen(false)}><i className="sheet-dot" aria-hidden="true" />{online.toLocaleString()} online now<ChevronRight size={16} aria-hidden="true" /></Link>
              )}
              {more.map(({ to, label, icon: Icon }) => (
                <Link to={to} key={to} aria-current={isActive(to) ? 'page' : undefined} onClick={() => setOpen(false)}>
                  <Icon size={19} aria-hidden="true" />{label}<ChevronRight size={16} aria-hidden="true" />
                </Link>
              ))}
              {user
                ? <button type="button" onClick={() => { setOpen(false); onSignOut(); }}><LogOut size={19} aria-hidden="true" />Sign out</button>
                : <><Link to="/signup" className="sheet-primary">Create free account</Link><Link to="/login" className="sheet-secondary">Sign in</Link></>}
            </nav>
          </div>
        </>
      )}
      <nav className="tabbar" aria-label="App navigation">
        {(dailyFirst ? [daily, test, learn, race] : [test, race, learn, daily]).map(({ to, label, icon: Icon }) => (
          <Link to={to} key={to} aria-current={!open && pathname === to ? 'page' : undefined} onClick={() => setOpen(false)}>
            <span><Icon size={21} aria-hidden="true" />{to === '/daily' && dailyPending && <i aria-label="Not played yet" />}</span>{label}
          </Link>
        ))}
        <button type="button" className={open || inMore ? 'tab-on' : ''} aria-expanded={open} aria-controls="more-sheet" onClick={() => setOpen((value) => !value)}>
          <span><Ellipsis size={21} aria-hidden="true" /></span>More
        </button>
      </nav>
    </>
  );
}
