import { Fragment, useEffect, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getLeague, knownLeague, type Account, type League } from '../../api';
import ErrorState from '../../components/ErrorState';
import { PageSkeleton } from '../../components/Loading';
import { countryFlag } from '../../lib/countries';
import { ordinal } from '../../lib/format';

const TIERS = ['Bronze', 'Silver', 'Gold', 'Sapphire', 'Diamond'];
const TIER_COLORS = ['#c8804a', '#aab2c5', '#f5c542', '#6f9be8', '#7fd6cf'];
const GROUP_SIZE = 20;
/** Promotion needs a group of at least this many. */
const MIN_GROUP = 3;
/** What an ordinary test earns, to turn an XP gap into a number of tests. */
const XP_PER_TEST = 40;

const plural = (value: number, one: string) => `${value} ${value === 1 ? one : `${one}s`}`;

function timeLeft(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds % 86400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  if (days) return hours ? `${plural(days, 'day')} ${plural(hours, 'hour')}` : plural(days, 'day');
  if (hours) return minutes ? `${plural(hours, 'hour')} ${plural(minutes, 'minute')}` : plural(hours, 'hour');
  return plural(Math.max(1, minutes), 'minute');
}

function Crest({ tier, size }: { tier: number; size: number }) {
  return <Shield size={size} strokeWidth={1.8} color={TIER_COLORS[tier]} fill={TIER_COLORS[tier]} fillOpacity={0.22} aria-hidden="true" />;
}

/** What to do next, in one line: the gap to promotion, or what opens it. */
function Goal({ league }: { league: League }) {
  const mine = league.rows.find((row) => row.isYou);
  if (!league.joined || !mine) return <>Finish any run to join this week’s group.</>;
  const next = league.tiers[league.tier + 1];
  if (!next) return mine.rank === 1 ? <>You’re first in the top league. Stay there until Monday.</> : <>You’re {ordinal(mine.rank)} in the top league.</>;
  if (!league.promote) {
    const missing = Math.max(1, MIN_GROUP - league.rows.length);
    return <>{mine.rank === 1 && 'You’re first. '}<b>{plural(missing, 'more typist')}</b> in your group and promotion to {next} opens.</>;
  }
  if (mine.rank <= league.promote && mine.xp > 0) return <>You’re on course for <b>{next}</b>. Keep your place until Monday.</>;
  const gap = league.rows[league.promote - 1].xp - mine.xp + 1;
  const tests = Math.ceil(gap / XP_PER_TEST);
  return <><b>{gap.toLocaleString()} XP more</b> moves you {league.promote === 1 ? 'into 1st' : `into the top ${league.promote}`} and up to {next}.{tests <= 25 && ` That’s about ${plural(tests, 'test')}.`}</>;
}

function Ladder({ tiers, tier }: { tiers: string[]; tier: number }) {
  return (
    <ol className="wl-ladder" aria-label="Leagues">
      {tiers.map((name, index) => (
        <li key={name} className={index === tier ? 'wl-now' : index < tier ? 'wl-past' : ''} style={{ '--tier': TIER_COLORS[index], '--now': TIER_COLORS[tier] } as CSSProperties} aria-current={index === tier ? 'step' : undefined}>
          <Shield size={15} aria-hidden="true" /><span>{name}</span>
        </li>
      ))}
    </ol>
  );
}

const EARN = [{ to: '/', label: 'Speed test' }, { to: '/game-zone', label: 'Race' }, { to: '/daily', label: 'Daily challenge' }, { to: '/learn', label: 'Lesson' }];

const STEPS = [
  { title: 'Finish a run', text: 'Your first run of the week puts you in a group of about 20 typists.' },
  { title: 'Collect XP', text: 'Tests, races, daily challenges and lessons all add to your weekly total.' },
  { title: 'Move up on Monday', text: 'The week closes at 00:00 UTC and the top of each group reaches the next league.' },
];

/** One player's lane: the bar is as long as their XP, measured against the leader. */
function Lane({ row, top, order, up }: { row: League['rows'][number]; top: number; order: number; up: boolean }) {
  return (
    <li className={`wl-lane ${row.isYou ? 'wl-mine' : up ? 'wl-up' : ''}`} style={{ '--share': row.xp / top, '--order': Math.min(order, 12) } as CSSProperties}>
      <span className="wl-rank">{row.rank}</span>
      <span className="wl-name">
        {row.country && <span aria-hidden="true">{countryFlag(row.country)}</span>}
        {row.username ? <Link to={`/u/${row.username}`} title={row.name}>{row.name}</Link> : <span className="wl-text" title={row.name}>{row.name}</span>}
        {row.isYou && <small>You</small>}
      </span>
      <span className="wl-track" aria-hidden="true"><i /></span>
      <span className="wl-xp"><b>{row.xp.toLocaleString()}</b> XP</span>
    </li>
  );
}

export default function LeaguePage({ user, token }: { user: Account | null; token: string }) {
  const [league, setLeague] = useState(() => (token ? knownLeague(token) : null));
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) return;
    const stop = new AbortController();
    getLeague(token, stop.signal).then((next) => { if (!stop.signal.aborted) setLeague(next); }).catch((reason) => { if (!stop.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not load your league.'); });
    return () => stop.abort();
  }, [token, attempt]);

  if (!user) {
    return (
      <div className="game-zone wl">
        <header className="wl-head">
          <Crest tier={0} size={56} />
          <div><h1>Weekly leagues</h1><p>Compete with about 20 typists at your level. Finish near the top and move up on Monday.</p></div>
          <Link to="/signup" className="primary-button wl-go">Join for free <ArrowRight size={16} aria-hidden="true" /></Link>
        </header>
        <Ladder tiers={TIERS} tier={0} />
        <section aria-labelledby="wl-how">
          <div className="wl-title"><h2 id="wl-how">How it works</h2></div>
          <ol className="wl-how">
            {STEPS.map(({ title, text }, index) => <li key={title}><span aria-hidden="true">{index + 1}</span><b>{title}</b><p>{text}</p></li>)}
          </ol>
        </section>
      </div>
    );
  }
  if (error) return <div className="game-zone"><ErrorState message={error} onRetry={() => { setError(''); setAttempt((value) => value + 1); }} /></div>;
  if (!league) return <div className="game-zone wl"><PageSkeleton shape="table" label="Loading your league" /></div>;

  const { rows, tiers, tier, promote, demote, last } = league;
  const moved = last ? last.to - last.from : 0;
  const top = Math.max(1, ...rows.map((row) => row.xp));

  return (
    <div className="game-zone wl">
      {/* only news: finishing in the same league again is not worth a line */}
      {last && moved !== 0 && (
        <p className={`wl-news ${moved > 0 ? 'wl-news-up' : ''}`} role="status">
          {moved > 0 ? <ArrowUp size={16} aria-hidden="true" /> : <ArrowDown size={16} aria-hidden="true" />}
          <span>{moved > 0 ? <><b>You moved up to {tiers[last.to]}.</b> You finished {ordinal(last.rank)} of {last.size} last time.</> : <><b>You’re in {tiers[last.to]} this week.</b> Finish near the top to go back up.</>}</span>
        </p>
      )}
      <header className="wl-head">
        <Crest tier={tier} size={56} />
        <div><h1>{tiers[tier]} league</h1><p><Goal league={league} /></p></div>
        <Link to="/" className="primary-button wl-go">Take a test <ArrowRight size={16} aria-hidden="true" /></Link>
      </header>
      <Ladder tiers={tiers} tier={tier} />
      <section aria-labelledby="wl-group">
        <div className="wl-title">
          <h2 id="wl-group">Your group</h2>
          <span title="Weeks end on Monday at 00:00 UTC">Ends in <b>{timeLeft(league.endsInSeconds)}</b></span>
        </div>
        {league.joined ? (
          <ol className="wl-rows">
            {rows.map((row, index) => (
              <Fragment key={`${row.rank}-${row.username ?? row.name}`}>
                {promote > 0 && index === promote && <li className="wl-line"><span>{promote === 1 ? `1st place moves up to ${tiers[tier + 1]}` : `Top ${promote} move up to ${tiers[tier + 1]}`}</span></li>}
                {demote > 0 && index === rows.length - demote && <li className="wl-line"><span>Bottom {demote} move down to {tiers[tier - 1]}</span></li>}
                <Lane row={row} top={top} order={index} up={index < promote && row.xp > 0} />
              </Fragment>
            ))}
            {rows.length < MIN_GROUP && <li className="wl-room"><i /><i /><span>Room for {GROUP_SIZE - rows.length} more. New typists join as they finish their first run this week.</span></li>}
          </ol>
        ) : <p className="wl-empty">Your group fills up with people who type this week. Play once and you’re in.</p>}
      </section>
      <footer className="wl-earn">
        <span>Everything you type earns XP</span>
        <nav aria-label="Earn XP">{EARN.map(({ to, label }) => <Link to={to} key={to}>{label} <ArrowRight size={13} aria-hidden="true" /></Link>)}</nav>
      </footer>
    </div>
  );
}
