import type { MouseEvent } from 'react';
import { ChevronsUpDown, LogOut, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Account, UserStats } from '../api';
import { useDetailsMenu } from '../hooks/useDetailsMenu';
import { initial, wordFor } from '../lib/format';
import { levelInfo } from '../lib/progress';
import { ProgressIcon, SettingsIcon } from './NavIcons';
import { t } from '../lib/i18n';

/** Choosing something in a menu closes it. */
const closeOnPick = (event: MouseEvent<HTMLElement>) => {
  if ((event.target as Element).closest('a, button')) event.currentTarget.parentElement?.removeAttribute('open');
};
const profilePath = (user: Account) => (user.username ? `/u/${user.username}` : '/stats');
const readLevel = (stats: UserStats | null) => (stats ? levelInfo(stats.totalXp) : null);

interface PlayerMenuProps { user: Account; stats: UserStats | null; onSignOut: () => void }

/** The account menu at the foot of the sidebar. */
function PlayerCard({ user, stats, onSettings, onSignOut }: PlayerMenuProps & { onSettings: boolean }) {
  const { menu } = useDetailsMenu();
  const level = readLevel(stats);
  const fill = level && { width: `${level.fraction * 100}%` };
  return (
    <details className="player-card" ref={menu}>
      <summary className="player-top" aria-label={t('Account menu')} title={t('Account menu')}>
        <span className="player-avatar" aria-hidden="true">{initial(user.name)}</span>
        <span className="player-who">
          <strong title={user.name}>{user.name}</strong>
          <span className="player-sub">{level ? t('Level {0}', level.level) : t('Signed in')}</span>
          {fill && <span className="player-xp" aria-hidden="true"><i style={fill} /></span>}
        </span>
        <ChevronsUpDown className="player-chevron" size={16} aria-hidden="true" />
      </summary>
      <div className="player-pop" onClick={closeOnPick}>
        {level && fill && (
          <div className="player-level">
            <p><strong>{level.title}</strong><span>{t('{0} XP to level {1}', level.toNext, level.level + 1)}</span></p>
            <div aria-hidden="true"><i style={fill} /></div>
          </div>
        )}
        <Link to={profilePath(user)} title={t('View profile')}><UserRound size={16} aria-hidden="true" />{t('View profile')}</Link>
        <Link to="/settings" title={t('Settings')} aria-current={onSettings ? 'page' : undefined}><SettingsIcon size={16} />{t('Settings')}</Link>
        <button type="button" className="player-signout" title={t('Sign out')} onClick={onSignOut}><LogOut size={16} aria-hidden="true" />{t('Sign out')}</button>
      </div>
    </details>
  );
}

function GuestCard({ runs, onSettings }: { runs: number; onSettings: boolean }) {
  return (
    <div className="account-card account-card-guest">
      <div className="account-guest-copy">
        <strong>{t('Playing as guest')}</strong>
        <span>{runs > 0 ? t('{0} {1} saved on this device. Sign up to keep {2} for good.', runs, wordFor(runs, 'run'), wordFor(runs, 'it', 'them')) : t('Sign up free to keep your scores, streaks and race wins.')}</span>
      </div>
      <Link className="account-signin" to="/signup" aria-label={t('Create a free account')} title={t('Create a free account')}><UserRound size={15} /><span>{t('Create free account')}</span></Link>
      <Link className="account-login" to="/login">{t('I already have an account')}</Link>
      <Link className="account-settings" to="/settings" aria-label={t('Settings')} title={t('Settings')} aria-current={onSettings ? 'page' : undefined}><SettingsIcon size={16} /><span>{t('Settings')}</span></Link>
    </div>
  );
}

interface AccountCardProps {
  user: Account | null;
  stats: UserStats | null;
  guestRuns: number;
  /** The settings are the page on screen. */
  onSettings: boolean;
  onSignOut: () => void;
}

/** Who is playing, at the foot of the sidebar. */
export default function AccountCard({ user, stats, guestRuns, onSettings, onSignOut }: AccountCardProps) {
  return user
    ? <PlayerCard user={user} stats={stats} onSettings={onSettings} onSignOut={onSignOut} />
    : <GuestCard runs={guestRuns} onSettings={onSettings} />;
}

/** The same menu in the top bar of a phone, which has no sidebar. */
export function PhoneAccountMenu({ user, stats, onSignOut }: PlayerMenuProps) {
  const { menu } = useDetailsMenu();
  const level = readLevel(stats);
  return (
    <details className="tb-profile" ref={menu}>
      <summary className="tb-avatar" aria-label={t('Account menu')} title={user.name}>{initial(user.name)}</summary>
      <div className="tb-profile-pop" onClick={closeOnPick}>
        <div className="tb-profile-who"><strong title={user.name}>{user.name}</strong><span>{level ? t('Level {0}', level.level) : t('Signed in')}</span></div>
        <Link to={profilePath(user)}><UserRound size={16} aria-hidden="true" />{t('View profile')}</Link>
        <Link to="/stats"><ProgressIcon size={16} />{t('My progress')}</Link>
        <Link to="/settings"><SettingsIcon size={16} />{t('Settings')}</Link>
        <button type="button" className="tb-signout" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />{t('Sign out')}</button>
      </div>
    </details>
  );
}
