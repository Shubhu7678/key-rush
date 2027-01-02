import { Link } from 'react-router-dom';
import { DailyIcon, DashboardIcon, LeaderboardIcon, LearnIcon, ProgressIcon, RaceIcon, SpeedIcon } from './NavIcons';
import { isPractice, isRankings, type PageName } from './studioRoute';
import { t } from '../lib/i18n';

interface MobileLinksProps {
  page: PageName;
  isAdmin: boolean;
  /** Opens or closes the drawer these links are in. */
  onOpen: (open: boolean) => void;
}

/** The main pages at the top of the drawer on narrow screens. The pages with a drawer of their own leave it open. */
export default function MobileLinks({ page, isAdmin, onOpen }: MobileLinksProps) {
  const links = [
    { to: '/game-zone', label: t('Race online'), icon: RaceIcon, active: page === 'race', keepsOpen: !isPractice(page) },
    { to: '/daily', label: t('Daily challenge'), text: t('Daily'), icon: DailyIcon },
    { to: '/', label: t('Speed test'), icon: SpeedIcon, active: page === 'test', keepsOpen: true },
    { to: '/leaderboard', label: t('Rankings'), icon: LeaderboardIcon, active: isRankings(page) },
    { to: '/learn', label: t('Learn to type'), icon: LearnIcon, active: page === 'learn', keepsOpen: true },
    { to: '/stats', label: t('My progress'), icon: ProgressIcon, active: page === 'progress' },
    ...(isAdmin ? [{ to: '/admin', label: t('Admin dashboard'), text: t('Admin'), icon: DashboardIcon }] : []),
  ];
  return (
    <nav className="mobile-primary-links" aria-label={t('Main navigation')}>
      {links.map(({ to, label, text = label, icon: Icon, active, keepsOpen = false }) => (
        <Link className={active === undefined ? 'primary-nav-link' : `primary-nav-link ${active ? 'primary-nav-link-active' : ''}`} to={to} key={to} aria-label={label} onClick={() => onOpen(keepsOpen)}>
          <Icon size={17} /><span>{text}</span>
        </Link>
      ))}
    </nav>
  );
}
