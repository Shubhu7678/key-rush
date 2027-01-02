import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { UserStats } from '../../api';
import { AchievementGlyph } from '../../components/AchievementIcons';
import { getGuestRuns } from '../../lib/guestRuns';
import { factsFromGuest, factsFromStats, nextBadge } from './nextBadge';
import { t, tx } from '../../lib/i18n';

const HIDDEN_KEY = 'keyrush-next-badge-hidden';

/** The one badge to aim for next: the three first ones for someone new, then whichever is nearest. */
export default function FirstSteps({ stats, signedIn, onType }: { stats: UserStats | null; signedIn: boolean; onType: () => void }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1');
  // Until a signed-in player's record has arrived, there is no telling what they have done.
  if (hidden || (signedIn && !stats)) return null;
  const { next, first, earned } = nextBadge(signedIn && stats ? factsFromStats(stats) : factsFromGuest(getGuestRuns()));
  if (!next) return null;

  function hide() {
    localStorage.setItem(HIDDEN_KEY, '1');
    setHidden(true);
  }

  return (
    <section className="fsteps" aria-labelledby="fsteps-title">
      <AchievementGlyph id={next.id} size={64} />
      <div className="fsteps-text">
        <h2 id="fsteps-title">{next.title}</h2>
        <p>{next.why}</p>
        {next.progress ? (
          <>
            <div className="fsteps-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (next.progress.now / next.progress.target) * 100)}%` }} /></div>
            <small><span>{next.progress.from}</span><span>{next.progress.goal}</span></small>
          </>
        ) : (
          <>
            <div className="fsteps-bar fsteps-parts" aria-hidden="true">{[0, 1, 2].map((part) => <span className={part < (first ?? 0) ? 'fsteps-on' : ''} key={part} />)}</div>
            <small>{t('{0} of 3 first badges', first)}</small>
          </>
        )}
      </div>
      <div className="fsteps-side">
        <div>
          <button type="button" className="fsteps-hide" onClick={hide}>{t('Hide this')}</button>
          {next.to === '/'
            ? <button type="button" className="fsteps-go" onClick={onType}>{next.action}</button>
            : <Link className="fsteps-go" to={next.to}>{next.action} <ArrowRight size={16} aria-hidden="true" /></Link>}
        </div>
        {earned.length > 0 && (
          <Link className="fsteps-earned" to="/stats?tab=overview" aria-label={t('{0} {1} earned. See my progress', earned.length, earned.length === 1 ? t('badge') : t('badges'))}>
            {tx('Earned {0}{1}', earned.slice(-3).map((id) => <AchievementGlyph id={id} size={19} key={id} />), earned.length > 3 && <span>+{earned.length - 3}</span>)}
          </Link>
        )}
      </div>
    </section>
  );
}
