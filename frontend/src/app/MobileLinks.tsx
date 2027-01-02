import { Link } from 'react-router-dom';
import { DailyIcon, DashboardIcon, LeaderboardIcon, LearnIcon, ProgressIcon, RaceIcon, SpeedIcon } from './NavIcons';
import { isPractice, isRankings, type PageName } from './studioRoute';

interface MobileLinksProps {
  page: PageName;
  isAdmin: boolean;
  /** Opens or closes the drawer these links are in. */
  onOpen: (open: boolean) => void;
}

/** The main pages at the top of the drawer on narrow screens. The pages with a drawer of their own leave it open. */
export default function MobileLinks({ page, isAdmin, onOpen }: MobileLinksProps) {
  const links = [
    { to: '/game-zone', label: 'Race online', icon: RaceIcon, active: page === 'race', keepsOpen: !isPractice(page) },
    { to: '/daily', label: 'Daily challenge', text: 'Daily', icon: DailyIcon },
    { to: '/', label: 'Speed test', icon: SpeedIcon, active: page === 'test', keepsOpen: true },
    { to: '/leaderboard', label: 'Rankings', icon: LeaderboardIcon, active: isRankings(page) },
    { to: '/learn', label: 'Learn to type', icon: LearnIcon, active: page === 'learn', keepsOpen: true },
    { to: '/stats', label: 'My progress', icon: ProgressIcon, active: page === 'progress' },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin dashboard', text: 'Admin', icon: DashboardIcon }] : []),
  ];
  return (
    <nav className="mobile-primary-links" aria-label="Main navigation">
      {links.map(({ to, label, text = label, icon: Icon, active, keepsOpen = false }) => (
        <Link className={active === undefined ? 'primary-nav-link' : `primary-nav-link ${active ? 'primary-nav-link-active' : ''}`} to={to} key={to} aria-label={label} onClick={() => onOpen(keepsOpen)}>
          <Icon size={17} /><span>{text}</span>
        </Link>
      ))}
    </nav>
  );
}
