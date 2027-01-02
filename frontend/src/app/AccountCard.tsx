import type { MouseEvent } from 'react';
import { ChevronsUpDown, LogOut, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Account, UserStats } from '../api';
import { useDetailsMenu } from '../hooks/useDetailsMenu';
import { initial, wordFor } from '../lib/format';
import { levelInfo } from '../lib/progress';
import { ProgressIcon, SettingsIcon } from './NavIcons';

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
      <summary className="player-top" aria-label="Account menu" title="Account menu">
        <span className="player-avatar" aria-hidden="true">{initial(user.name)}</span>
        <span className="player-who">
          <strong title={user.name}>{user.name}</strong>
          <span className="player-sub">{level ? `Level ${level.level}` : 'Signed in'}</span>
          {fill && <span className="player-xp" aria-hidden="true"><i style={fill} /></span>}
        </span>
        <ChevronsUpDown className="player-chevron" size={16} aria-hidden="true" />
      </summary>
      <div className="player-pop" onClick={closeOnPick}>
        {level && fill && (
          <div className="player-level">
            <p><strong>{level.title}</strong><span>{level.toNext} XP to level {level.level + 1}</span></p>
            <div aria-hidden="true"><i style={fill} /></div>
          </div>
        )}
        <Link to={profilePath(user)} title="View profile"><UserRound size={16} aria-hidden="true" />View profile</Link>
        <Link to="/settings" title="Settings" aria-current={onSettings ? 'page' : undefined}><SettingsIcon size={16} />Settings</Link>
        <button type="button" className="player-signout" title="Sign out" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />Sign out</button>
      </div>
    </details>
  );
}

function GuestCard({ runs, onSettings }: { runs: number; onSettings: boolean }) {
  return (
    <div className="account-card account-card-guest">
      <div className="account-guest-copy">
        <strong>Playing as guest</strong>
        <span>{runs > 0 ? `${runs} ${wordFor(runs, 'run')} saved on this device. Sign up to keep ${wordFor(runs, 'it', 'them')} for good.` : 'Sign up free to keep your scores, streaks and race wins.'}</span>
      </div>
      <Link className="account-signin" to="/signup" aria-label="Create a free account" title="Create a free account"><UserRound size={15} /><span>Create free account</span></Link>
      <Link className="account-login" to="/login">I already have an account</Link>
      <Link className="account-settings" to="/settings" aria-label="Settings" title="Settings" aria-current={onSettings ? 'page' : undefined}><SettingsIcon size={16} /><span>Settings</span></Link>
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
      <summary className="tb-avatar" aria-label="Account menu" title={user.name}>{initial(user.name)}</summary>
      <div className="tb-profile-pop" onClick={closeOnPick}>
        <div className="tb-profile-who"><strong title={user.name}>{user.name}</strong><span>{level ? `Level ${level.level}` : 'Signed in'}</span></div>
        <Link to={profilePath(user)}><UserRound size={16} aria-hidden="true" />View profile</Link>
        <Link to="/stats"><ProgressIcon size={16} />My progress</Link>
        <Link to="/settings"><SettingsIcon size={16} />Settings</Link>
        <button type="button" className="tb-signout" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />Sign out</button>
      </div>
    </details>
  );
}
