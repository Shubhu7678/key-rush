import { useEffect, useState } from 'react';
import { ChevronRight, Ellipsis, LogOut, UserRound } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import type { Account } from '../api';
import { isCompetePath } from '../features/rankings/CompeteTabs';
import { wordFor } from '../lib/format';
import { DailyIcon, DashboardIcon, ExamIcon, LeaderboardIcon, LearnIcon, ProgressIcon, RaceIcon, SettingsIcon, SpeedIcon } from './NavIcons';
import type { Menu } from './useMenu';
import { t, tx } from '../lib/i18n';

const learn = { to: '/learn', label: t('Learn'), icon: LearnIcon };
const test = { to: '/', label: t('Test'), icon: SpeedIcon };
const daily = { to: '/daily', label: t('Daily'), icon: DailyIcon };
const race = { to: '/game-zone', label: t('Race'), icon: RaceIcon };

/** Phone navigation: a bottom tab bar, with everything else in a sheet. */
export default function MobileNav({ user, online, menu, onSignOut }: { user: Account | null; online: number | null; menu: Menu; onSignOut: () => void }) {
  const { friendsWaiting, dailyPending, dailyFirst } = menu;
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
    ...(menu.showRankings ? [{ to: '/leaderboard', label: friendsWaiting ? t('Rankings ({0} friend {1})', friendsWaiting, wordFor(friendsWaiting, 'request')) : t('Rankings'), icon: LeaderboardIcon }] : []),
    ...(menu.exam ? [{ to: '/exam', label: t('Exam practice'), icon: ExamIcon }] : []),
    ...(menu.showProgress ? [{ to: '/stats', label: t('My progress'), icon: ProgressIcon }] : []),
    ...(user?.username ? [{ to: `/u/${user.username}`, label: t('My profile'), icon: UserRound }] : []),
    { to: '/settings', label: t('Settings'), icon: SettingsIcon },
    ...(user?.isAdmin ? [{ to: '/admin', label: t('Admin dashboard'), icon: DashboardIcon }] : []),
  ];
  const isActive = (to: string) => pathname === to || (to === '/leaderboard' && isCompetePath(pathname));
  const inMore = more.some((item) => isActive(item.to));

  return (
    <>
      {open && (
        <>
          <button type="button" className="sheet-backdrop" onClick={() => setOpen(false)} aria-label={t('Close menu')} />
          <div className="sheet" id="more-sheet" role="dialog" aria-label={t('More')}>
            <p className="sheet-who">
              <strong>{user?.name ?? t('Playing as guest')}</strong>
              <span>{user ? t('Signed in') : t('Sign up to keep your scores and streaks.')}</span>
            </p>
            <nav aria-label={t('More pages')}>
              {online !== null && online > 1 && (
                <Link to="/game-zone#online" onClick={() => setOpen(false)}><i className="sheet-dot" aria-hidden="true" />{t('{0} online now', online.toLocaleString())}<ChevronRight size={16} aria-hidden="true" /></Link>
              )}
              {more.map(({ to, label, icon: Icon }) => (
                <Link to={to} key={to} aria-current={isActive(to) ? 'page' : undefined} onClick={() => setOpen(false)}>
                  <Icon size={19} aria-hidden="true" />{label}<ChevronRight size={16} aria-hidden="true" />
                </Link>
              ))}
              {user
                ? <button type="button" onClick={() => { setOpen(false); onSignOut(); }}><LogOut size={19} aria-hidden="true" />{t('Sign out')}</button>
                : <><Link to="/signup" className="sheet-primary">{t('Create free account')}</Link><Link to="/login" className="sheet-secondary">{t('Sign in')}</Link></>}
            </nav>
          </div>
        </>
      )}
      <nav className="tabbar" aria-label={t('App navigation')}>
        {(dailyFirst ? [daily, test, learn, race] : [test, race, learn, daily]).map(({ to, label, icon: Icon }) => (
          <Link to={to} key={to} aria-current={!open && pathname === to ? 'page' : undefined} onClick={() => setOpen(false)}>
            <span><Icon size={21} aria-hidden="true" />{to === '/daily' && dailyPending && <i aria-label={t('Not played yet')} />}</span>{label}
          </Link>
        ))}
        <button type="button" className={open || inMore ? 'tab-on' : ''} aria-expanded={open} aria-controls="more-sheet" onClick={() => setOpen((value) => !value)}>
          {tx('{0}More', <span><Ellipsis size={21} aria-hidden="true" /></span>)}
        </button>
      </nav>
    </>
  );
}
