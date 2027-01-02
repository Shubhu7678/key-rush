import type { CSSProperties, ReactNode } from 'react';
import { ArrowUpRight, Flame } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Account, UserStats } from '../api';
import ThemeButton from '../components/ThemeButton';
import OnlineMenu from '../features/race/OnlineMenu';
import type { Theme } from '../hooks/useTheme';
import { initial } from '../lib/format';
import { PhoneAccountMenu } from './AccountCard';
import { DailyIcon, RaceIcon } from './NavIcons';
import { PAGES, type PageName } from './studioRoute';
import type { Today } from './today';
import { t } from '../lib/i18n';

interface TopBarProps {
  user: Account | null;
  token: string;
  stats: UserStats | null;
  page: PageName;
  online: number | null;
  today: Today | null;
  /** Today's challenge has not been played yet. */
  dailyPending: boolean;
  theme: Theme;
  onToggleTheme: () => void;
  onSignOut: () => void;
  /** Opens the lessons on narrow screens. */
  lessonsButton: ReactNode;
  /** Today's goal, beside the title. */
  goal: ReactNode;
}

/** One thing to do next: today's challenge while it is waiting, otherwise a race. A lesson is its own next step. */
function findNextStep({ page, dailyPending, user, stats }: Pick<TopBarProps, 'page' | 'dailyPending' | 'user' | 'stats'>) {
  if (page === 'learn') return null;
  if (dailyPending) return page === 'daily' ? null : { to: '/daily', label: t('Today’s challenge'), icon: DailyIcon, waiting: true };
  return page === 'race' || (user && !stats) ? null : { to: '/game-zone', label: t('Quick race'), icon: RaceIcon, waiting: false };
}

export default function TopBar({ user, token, stats, page, online, today, dailyPending, theme, onToggleTheme, onSignOut, lessonsButton, goal }: TopBarProps) {
  const { title, icon: PageIcon, tint } = PAGES[page];
  const nextStep = findNextStep({ page, dailyPending, user, stats });
  return (
    <header className="topbar">
      <div className="topbar-left">
        {lessonsButton}
        <span className="tb-title" style={{ '--tint': `var(--tint-${tint})` } as CSSProperties}>
          <span aria-hidden="true"><PageIcon size={16} /></span>
          <strong>{title}</strong>
        </span>
        {goal}
      </div>
      <div className="topbar-right">
        {/* A lone "1 online" is only the player themselves. */}
        {online !== null && online > 1 && <OnlineMenu online={online} token={token} />}
        {stats && (
          <Link className="tb-today" to="/stats" title={t('{0} day streak. Typing time: {1}.', stats.currentStreak, today?.label ?? '')}>
            <span className={stats.currentStreak > 0 ? 'tb-hot' : ''}><Flame size={14} aria-hidden="true" /><b>{stats.currentStreak}</b><span className="visually-hidden"> {t('day streak')}</span></span>
          </Link>
        )}
        {nextStep && <Link className="tb-next" to={nextStep.to}><nextStep.icon size={17} />{nextStep.label}{nextStep.waiting && <><i aria-hidden="true" /><span className="visually-hidden"> {t('(not played yet)')}</span></>}</Link>}
        <ThemeButton theme={theme} onToggle={onToggleTheme} />
        {user ? <>
          <Link className="tb-me" to="/stats" aria-label={t('My progress')} title={t('My progress')} aria-current={page === 'progress' ? 'page' : undefined}>{initial(user.name)}</Link>
          <PhoneAccountMenu user={user} stats={stats} onSignOut={onSignOut} />
        </> : <Link className="topbar-signin" to="/login">{t('Sign in')} <ArrowUpRight size={14} /></Link>}
      </div>
    </header>
  );
}
