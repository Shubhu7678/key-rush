import { Link, useLocation } from 'react-router-dom';
import { t } from '../../lib/i18n';

/** Each tab keeps the address it had as a page of its own, so old links still work. */
const TABS = [{ to: '/leaderboard', label: t('Leaderboard') }, { to: '/league', label: t('Weekly league') }, { to: '/friends', label: t('Friends') }];
export const isCompetePath = (pathname: string) => TABS.some(({ to }) => to === pathname);

export default function CompeteTabs({ friendsWaiting }: { friendsWaiting: number }) {
  const { pathname } = useLocation();
  return (
    <nav className="pg-tabs cp-tabs" aria-label={t('Rankings')}>
      {TABS.map(({ to, label }) => (
        <Link key={to} to={to} aria-current={pathname === to ? 'page' : undefined}>
          {label}{to === '/friends' && friendsWaiting > 0 && <span className="nav-new" title={t('Waiting for your answer')}>{friendsWaiting}<span className="visually-hidden"> {t('waiting for your answer')}</span></span>}
        </Link>
      ))}
    </nav>
  );
}
