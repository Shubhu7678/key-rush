import { useEffect, useState, type CSSProperties } from 'react';
import ErrorState from './ErrorState';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUp, BookOpen, CalendarDays, Check, ChevronRight, Gamepad2, Gem, Keyboard, Lock, Shield } from 'lucide-react';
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

const EARN = [
  { to: '/', label: 'Speed test', note: 'Quick runs add up', icon: Keyboard },
  { to: '/game-zone', label: 'Race online', note: 'Compete live', icon: Gamepad2 },
  { to: '/daily', label: 'Daily challenge', note: 'Bonus for the first finish', icon: CalendarDays },
  { to: '/learn', label: 'Learn to type', note: 'Lessons count too', icon: BookOpen },
];

const STEPS = [
  { title: 'Finish a run', text: 'Your first run of the week puts you in a group of about 20 typists.' },
  { title: 'Collect XP', text: 'Tests, races, daily challenges and lessons all add to your weekly total.' },
  { title: 'Move up on Monday', text: 'The week closes at 00:00 UTC and the top of each group reaches the next league.' },
];

/** The right-hand column: where the leagues lead, and how to climb. */
function Side({ tiers, tier }: { tiers: string[]; tier: number }) {
  return (
    <aside className="lgx-side">
      <section className="lgx-card" aria-labelledby="lgx-road">
        <h2 id="lgx-road">League path</h2>
        <ol className="lgx-road">
          {/* the top league is drawn first, so climbing goes up the list */}
          {tiers.map((name, index) => ({ name, index })).reverse().map(({ name, index }) => (
            <li key={name} className={index === tier ? 'lgx-now' : index < tier ? 'lgx-past' : 'lgx-locked'} style={{ '--tier': TIER_COLORS[index] } as CSSProperties} aria-current={index === tier ? 'step' : undefined}>
              <span><TierBadge tier={index} size={18} /></span>
              <b>{name}</b>
              {index === tier ? <small>You are here</small> : index < tier ? <Check size={15} aria-label="Cleared" /> : <Lock size={14} aria-label="Locked" />}
            </li>
          ))}
        </ol>
      </section>
      <section className="lgx-card" aria-labelledby="lgx-earn">
        <h2 id="lgx-earn">Earn XP</h2>
        <ul className="lgx-earn">
          {EARN.map(({ to, label, note, icon: Icon }) => (
            <li key={to}><Link to={to}><span><Icon size={17} aria-hidden="true" /></span><b>{label}<small>{note}</small></b><ChevronRight size={16} aria-hidden="true" /></Link></li>
          ))}
        </ul>
      </section>
    </aside>
  );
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
      <div className="game-zone league-page lgx">
        <div className="lgx-main">
          <section className="lgx-hero" style={{ '--tier': TIER_COLORS[0] } as CSSProperties}>
            <span className="lgx-crest"><TierBadge tier={0} size={46} /></span>
            <div className="lgx-title"><h1>Weekly leagues</h1><p>Compete with about 20 typists at your level. Earn XP all week, finish near the top and move up on Monday.</p></div>
            <Link to="/signup" className="primary-button lb-cta">Join for free <ArrowRight size={16} /></Link>
          </section>
          <section className="lgx-card" aria-labelledby="lgx-how">
            <h2 id="lgx-how">How it works</h2>
            <ol className="lgx-how">
              {STEPS.map(({ title, text }, index) => <li key={title}><span aria-hidden="true">{index + 1}</span><b>{title}</b><p>{text}</p></li>)}
            </ol>
          </section>
        </div>
        <Side tiers={['Bronze', 'Silver', 'Gold', 'Sapphire', 'Diamond']} tier={0} />
      </div>
    );
  }
  if (error) return <div className="game-zone"><ErrorState message={error} onRetry={() => { setError(''); setAttempt((value) => value + 1); }} /></div>;
  if (!league) return <div className="game-zone"><PageSkeleton shape="profile" label="Loading your league" /></div>;

  const name = league.tiers[league.tier];
  const last = league.last;
  const moved = last ? last.to - last.from : 0;
  const mine = league.rows.find((row) => row.isYou);
  const top = Math.max(1, ...league.rows.map((row) => row.xp));
  // A few empty seats show the group has room, without a wall of blank rows.
  const openSeats = Math.min(20 - league.rows.length, Math.max(0, 5 - league.rows.length));
  const days = Math.floor(league.endsInSeconds / 86400);

  return (
    <div className="game-zone league-page lgx">
      <div className="lgx-main">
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

        <section className="lgx-hero" style={{ '--tier': TIER_COLORS[league.tier] } as CSSProperties}>
          <span className="lgx-crest"><TierBadge tier={league.tier} size={46} /></span>
          <div className="lgx-title">
            <h1>{name} league</h1>
            <p>{league.joined ? goal(league) : 'Finish any run to join this week’s group.'}</p>
          </div>
          <dl className="lgx-facts">
            {mine && <div><dt>Your rank</dt><dd>{ordinal(mine.rank)}</dd></div>}
            {mine && <div><dt>Your XP</dt><dd>{mine.xp.toLocaleString()}</dd></div>}
            <div><dt>Ends in</dt><dd>{timeLeft(league.endsInSeconds)}</dd></div>
          </dl>
          {/* seven days, the ones already gone filled in */}
          <div className="lgx-week" aria-hidden="true">{Array.from({ length: 7 }, (_, index) => <i key={index} className={index < 6 - days ? 'lgx-gone' : index === 6 - days ? 'lgx-today' : ''} />)}</div>
        </section>

        {league.joined ? (
          <section className="lgx-card" aria-labelledby="lg-table">
            <div className="lgx-card-head">
              <h2 id="lg-table">Your group</h2>
              <span>{league.rows.length} of 20 typists · XP this week</span>
            </div>
            <ol className="lgx-rows">
              {league.rows.map((row, index) => {
                const up = row.rank <= league.promote && row.xp > 0;
                const down = !up && row.rank > league.rows.length - league.demote;
                const label = <>{row.country && <span className="lb-flag">{countryFlag(row.country)}</span>}{row.name}</>;
                return (
                  <li key={`${row.rank}-${row.username ?? row.name}`} className={`${row.isYou ? 'lgx-you' : ''} ${up ? 'lgx-up' : ''} ${down ? 'lgx-down' : ''}`} style={{ '--i': Math.min(index, 12) } as CSSProperties}>
                    <span className="lgx-rank">{row.rank}</span>
                    <span className="lgx-face" aria-hidden="true">{row.name.trim().charAt(0).toUpperCase()}</span>
                    <span className="lgx-who">
                      <span className="lgx-name">{row.username ? <Link to={`/u/${row.username}`}>{label}</Link> : <span>{label}</span>}{row.isYou && <small>you</small>}</span>
                      <span className="lgx-bar" aria-hidden="true"><i style={{ width: `${(row.xp / top) * 100}%` }} /></span>
                    </span>
                    <span className="lgx-xp">{up && <ArrowUp size={14} aria-label="Promotion zone" />}{down && <ArrowDown size={14} aria-label="Demotion zone" />}<strong>{row.xp.toLocaleString()}</strong> XP</span>
                  </li>
                );
              })}
              {Array.from({ length: openSeats }, (_, index) => (
                <li key={`open-${index}`} className="lgx-open" style={{ '--i': league.rows.length + index } as CSSProperties}>
                  <span className="lgx-rank">{league.rows.length + index + 1}</span>
                  <span className="lgx-face" aria-hidden="true">?</span>
                  <span className="lgx-who">Waiting for a typist</span>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <section className="lgx-card lgx-join">
            <p>Your group fills up with people who type this week. Play once and you’re in.</p>
            <Link to="/" className="primary-button start-go">Take a test <ArrowRight size={16} /></Link>
          </section>
        )}

        <p className="lg-rules">
          {league.promote > 0 ? `The top ${league.promote} move up` : 'Once a group has 3 or more typists, the top ones move up'}
          {league.demote > 0 ? ` and the bottom ${league.demote} move down` : ''}{league.promote > 0 ? ' every' : '. Leagues reset every'} Monday at 00:00 UTC. All XP counts.
        </p>
      </div>
      <Side tiers={league.tiers} tier={league.tier} />
    </div>
  );
}
