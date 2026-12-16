import { useEffect, useState } from 'react';
import ErrorState from './ErrorState';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUp, Gem, Shield } from 'lucide-react';
import { getLeague, type Account, type League } from './api';
import { countryFlag } from './countries';
import { PageSkeleton } from './Loading';
import { ordinal } from './RaceRecord';

const TIER_COLORS = ['#c8804a', '#aab2c5', '#f5c542', '#4f8ff7', '#5ee0d8'];

function timeLeft(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds % 86400 / 3600);
  if (days) return `${days}d ${hours}h`;
  return hours ? `${hours}h ${Math.floor(seconds % 3600 / 60)}m` : `${Math.max(1, Math.floor(seconds / 60))}m`;
}

function TierBadge({ tier, size = 22 }: { tier: number; size?: number }) {
  return tier >= 3 ? <Gem size={size} color={TIER_COLORS[tier]} aria-hidden="true" /> : <Shield size={size} color={TIER_COLORS[tier]} fill={TIER_COLORS[tier]} fillOpacity={0.25} aria-hidden="true" />;
}

/** What to do next, in one line: the gap to promotion, or to safety. */
function goal(league: League) {
  const mine = league.rows.find((row) => row.isYou);
  if (!mine) return '';
  const nextTier = league.tiers[league.tier + 1];
  if (!league.promote) {
    if (!nextTier) return 'You’re in the top league. Stay on top!';
    return `Promotion opens once ${3 - league.rows.length} more ${3 - league.rows.length === 1 ? 'typist joins' : 'typists join'} your group.`;
  }
  if (mine.rank <= league.promote) return `You’re on course for ${nextTier}. Keep your place until Monday.`;
  const target = league.rows[league.promote - 1].xp;
  return `${target - mine.xp + 1} XP more puts you in the promotion zone.`;
}

export default function LeaguePage({ user, token }: { user: Account | null; token: string }) {
  const [league, setLeague] = useState<League | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) return;
    getLeague(token).then(setLeague).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load your league.'));
  }, [token, attempt]);

  if (!user) {
    return (
      <div className="game-zone league-page">
        <section className="pg-card lg-hero">
          <TierBadge tier={0} size={44} />
          <div><h1>Weekly leagues</h1><p>Compete with about 20 typists at your level. Earn XP all week, finish near the top and move up on Monday.</p></div>
          <Link to="/signup" className="primary-button lb-cta">Join for free <ArrowRight size={16} /></Link>
        </section>
      </div>
    );
  }
  if (error) return <div className="game-zone"><ErrorState message={error} onRetry={() => { setError(''); setAttempt((value) => value + 1); }} /></div>;
  if (!league) return <div className="game-zone"><PageSkeleton shape="profile" label="Loading your league" /></div>;

  const name = league.tiers[league.tier];
  const last = league.last;
  const moved = last ? last.to - last.from : 0;

  return (
    <div className="game-zone league-page">
      {last && (
        <div className={`lg-result ${moved > 0 ? 'lg-result-up' : moved < 0 ? 'lg-result-down' : ''}`} role="status">
          {moved > 0 ? <ArrowUp size={18} /> : moved < 0 ? <ArrowDown size={18} /> : <TierBadge tier={last.to} size={18} />}
          <span>
            {moved > 0 ? <><strong>Promoted to {league.tiers[last.to]}!</strong> You finished {ordinal(last.rank)} of {last.size}.</>
              : moved < 0 ? <><strong>Moved down to {league.tiers[last.to]}.</strong> You finished {ordinal(last.rank)} of {last.size}. Win it back this week.</>
                : <>Last time you finished <strong>{ordinal(last.rank)} of {last.size}</strong> and stayed in {league.tiers[last.to]}.</>}
          </span>
        </div>
      )}

      <section className="pg-card lg-hero" style={{ ['--tier' as string]: TIER_COLORS[league.tier] }}>
        <TierBadge tier={league.tier} size={52} />
        <div>
          <h1>{name} league</h1>
          <p>{league.joined ? goal(league) : 'Finish any run to join this week’s group.'}</p>
        </div>
        <div className="lg-clock"><small>Ends in</small><strong>{timeLeft(league.endsInSeconds)}</strong></div>
      </section>

      <ol className="lg-ladder" aria-label="League tiers">
        {league.tiers.map((tier, index) => (
          <li key={tier} className={index === league.tier ? 'lg-now' : index > league.tier ? 'lg-locked' : ''} aria-current={index === league.tier ? 'step' : undefined}>
            <TierBadge tier={index} /> <span>{tier}</span>
          </li>
        ))}
      </ol>

      {league.joined ? (
        <section className="pg-card lb-card" aria-labelledby="lg-table">
          <div className="pg-card-head">
            <h2 id="lg-table">Your group</h2>
            <span>{league.rows.length} of 20 typists · XP earned this week</span>
          </div>
          <table className="lb-table">
            <thead><tr><th scope="col">#</th><th scope="col">Typist</th><th scope="col" className="lg-xp">XP</th></tr></thead>
            <tbody>
              {league.rows.map((row) => {
                const up = row.rank <= league.promote && row.xp > 0;
                const down = !up && row.rank > league.rows.length - league.demote;
                return (
                  <tr key={`${row.rank}-${row.username ?? row.name}`} className={`${row.isYou ? 'lb-you' : ''} ${up ? 'lg-up' : ''} ${down ? 'lg-down' : ''}`}>
                    <td className="lb-rank">{row.rank}</td>
                    <th scope="row" className="lb-name">
                      {row.username
                        ? <Link to={`/u/${row.username}`}>{row.country && <span className="lb-flag">{countryFlag(row.country)}</span>}{row.name}</Link>
                        : <span>{row.country && <span className="lb-flag">{countryFlag(row.country)}</span>}{row.name}</span>}
                      {row.isYou && <small>you</small>}
                    </th>
                    <td className="lg-xp">{up && <ArrowUp size={13} aria-label="Promotion zone" />}{down && <ArrowDown size={13} aria-label="Demotion zone" />}<strong>{row.xp.toLocaleString()}</strong></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ) : (
        <section className="pg-card daily-done">
          <p className="start-sub">Your group fills up with people who type this week. Play once and you’re in.</p>
          <Link to="/" className="primary-button start-go">Take a test <ArrowRight size={16} /></Link>
        </section>
      )}

      <p className="lg-rules">
        {league.promote > 0 ? `The top ${league.promote} move up` : 'The top typists move up once a group has 3 or more'}
        {league.demote > 0 ? ` and the bottom ${league.demote} move down` : ''} every Monday at 00:00 UTC. All XP counts: tests, races, lessons and the daily challenge.
      </p>
    </div>
  );
}
