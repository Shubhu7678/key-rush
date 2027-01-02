import { Link, useLocation } from 'react-router-dom';

/** Each tab keeps the address it had as a page of its own, so old links still work. */
const TABS = [{ to: '/leaderboard', label: 'Leaderboard' }, { to: '/league', label: 'Weekly league' }, { to: '/friends', label: 'Friends' }];
export const isCompetePath = (pathname: string) => TABS.some(({ to }) => to === pathname);

export default function CompeteTabs({ friendsWaiting }: { friendsWaiting: number }) {
  const { pathname } = useLocation();
  return (
    <nav className="pg-tabs cp-tabs" aria-label="Rankings">
      {TABS.map(({ to, label }) => (
        <Link key={to} to={to} aria-current={pathname === to ? 'page' : undefined}>
          {label}{to === '/friends' && friendsWaiting > 0 && <span className="nav-new" title="Waiting for your answer">{friendsWaiting}<span className="visually-hidden"> waiting for your answer</span></span>}
        </Link>
      ))}
    </nav>
  );
}
