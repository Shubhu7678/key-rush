import { Fragment, useEffect, useState, type CSSProperties } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Shield } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getLeague, knownLeague, type Account, type League } from '../../api';
import ErrorState from '../../components/ErrorState';
import { PageSkeleton } from '../../components/Loading';
import { countryFlag } from '../../lib/countries';
import { ordinal, wordFor } from '../../lib/format';
import { t, tx } from '../../lib/i18n';

const TIERS = [t('Bronze'), t('Silver'), t('Gold'), t('Sapphire'), t('Diamond')];
const TIER_COLORS = ['#c8804a', '#aab2c5', '#f5c542', '#6f9be8', '#7fd6cf'];
const GROUP_SIZE = 20;
/** Promotion needs a group of at least this many. */
const MIN_GROUP = 3;
/** What an ordinary test earns, to turn an XP gap into a number of tests. */
const XP_PER_TEST = 40;

const plural = (value: number, one: string) => `${value} ${wordFor(value, one)}`;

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
  if (!league.joined || !mine) return <>{t('Finish any run to join this week’s group.')}</>;
  const above = league.tiers[league.tier + 1];
  const next = above && t(above);
  if (!next) return mine.rank === 1 ? <>{t('You’re first in the top league. Stay there until Monday.')}</> : <>{t('You’re {0} in the top league.', ordinal(mine.rank))}</>;
  if (!league.promote) {
    const missing = Math.max(1, MIN_GROUP - league.rows.length);
    return <>{tx('{0}{1} in your group and promotion to {2} opens.', mine.rank === 1 && `${t('You’re first.')} `, <b>{plural(missing, 'more typist')}</b>, next)}</>;
  }
  if (mine.rank <= league.promote && mine.xp > 0) return <>{tx('You’re on course for {0}. Keep your place until Monday.', <b>{next}</b>)}</>;
  const gap = league.rows[league.promote - 1].xp - mine.xp + 1;
  const tests = Math.ceil(gap / XP_PER_TEST);
  return <>{tx('{0} moves you {1} and up to {2}.{3}', <b>{t('{0} XP more', gap.toLocaleString())}</b>, league.promote === 1 ? t('into 1st') : t('into the top {0}', league.promote), next, tests <= 25 && ` ${t('That’s about {0}.', plural(tests, 'test'))}`)}</>;
}

function Ladder({ tiers, tier }: { tiers: string[]; tier: number }) {
  return (
    <ol className="wl-ladder" aria-label={t('Leagues')}>
      {tiers.map((name, index) => (
        <li key={name} className={index === tier ? 'wl-now' : index < tier ? 'wl-past' : ''} style={{ '--tier': TIER_COLORS[index], '--now': TIER_COLORS[tier] } as CSSProperties} aria-current={index === tier ? 'step' : undefined}>
          <Shield size={15} aria-hidden="true" /><span>{name}</span>
        </li>
      ))}
    </ol>
  );
}

const EARN = [{ to: '/', label: t('Speed test') }, { to: '/game-zone', label: t('Race') }, { to: '/daily', label: t('Daily challenge') }, { to: '/learn', label: t('Lesson') }];

const STEPS = [
  { title: t('Finish a run'), text: t('Your first run of the week puts you in a group of about 20 typists.') },
  { title: t('Collect XP'), text: t('Tests, races, daily challenges and lessons all add to your weekly total.') },
  { title: t('Move up on Monday'), text: t('The week closes at 00:00 UTC and the top of each group reaches the next league.') },
];

/** One player's lane: the bar is as long as their XP, measured against the leader. */
function Lane({ row, top, order, up }: { row: League['rows'][number]; top: number; order: number; up: boolean }) {
  return (
    <li className={`wl-lane ${row.isYou ? 'wl-mine' : up ? 'wl-up' : ''}`} style={{ '--share': row.xp / top, '--order': Math.min(order, 12) } as CSSProperties}>
      <span className="wl-rank">{row.rank}</span>
      <span className="wl-name">
        {row.country && <span aria-hidden="true">{countryFlag(row.country)}</span>}
        {row.username ? <Link to={`/u/${row.username}`} title={row.name}>{row.name}</Link> : <span className="wl-text" title={row.name}>{row.name}</span>}
        {row.isYou && <small>{t('You')}</small>}
      </span>
      <span className="wl-track" aria-hidden="true"><i /></span>
      <span className="wl-xp">{tx('{0} XP', <b>{row.xp.toLocaleString()}</b>)}</span>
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
    getLeague(token, stop.signal).then((next) => { if (!stop.signal.aborted) setLeague(next); }).catch((reason) => { if (!stop.signal.aborted) setError(reason instanceof Error ? reason.message : t('Could not load your league.')); });
    return () => stop.abort();
  }, [token, attempt]);

  if (!user) {
    return (
      <div className="game-zone wl">
        <header className="wl-head">
          <Crest tier={0} size={56} />
          <div><h1>{t('Weekly leagues')}</h1><p>{t('Compete with about 20 typists at your level. Finish near the top and move up on Monday.')}</p></div>
          <Link to="/signup" className="primary-button wl-go">{t('Join for free')} <ArrowRight size={16} aria-hidden="true" /></Link>
        </header>
        <Ladder tiers={TIERS} tier={0} />
        <section aria-labelledby="wl-how">
          <div className="wl-title"><h2 id="wl-how">{t('How it works')}</h2></div>
          <ol className="wl-how">
            {STEPS.map(({ title, text }, index) => <li key={title}><span aria-hidden="true">{index + 1}</span><b>{title}</b><p>{text}</p></li>)}
          </ol>
        </section>
      </div>
    );
  }
  if (error) return <div className="game-zone"><ErrorState message={error} onRetry={() => { setError(''); setAttempt((value) => value + 1); }} /></div>;
  if (!league) return <div className="game-zone wl"><PageSkeleton shape="table" label={t('Loading your league')} /></div>;

  const { rows, tier, promote, demote, last } = league;
  const tiers = league.tiers.map((name) => t(name));
  const moved = last ? last.to - last.from : 0;
  const top = Math.max(1, ...rows.map((row) => row.xp));

  return (
    <div className="game-zone wl">
      {/* only news: finishing in the same league again is not worth a line */}
      {last && moved !== 0 && (
        <p className={`wl-news ${moved > 0 ? 'wl-news-up' : ''}`} role="status">
          {moved > 0 ? <ArrowUp size={16} aria-hidden="true" /> : <ArrowDown size={16} aria-hidden="true" />}
          <span>{moved > 0 ? <>{tx('{0} You finished {1} of {2} last time.', <b>{t('You moved up to {0}.', tiers[last.to])}</b>, ordinal(last.rank), last.size)}</> : <>{tx('{0} Finish near the top to go back up.', <b>{t('You’re in {0} this week.', tiers[last.to])}</b>)}</>}</span>
        </p>
      )}
      <header className="wl-head">
        <Crest tier={tier} size={56} />
        <div><h1>{t('{0} league', tiers[tier])}</h1><p><Goal league={league} /></p></div>
        <Link to="/" className="primary-button wl-go">{t('Take a test')} <ArrowRight size={16} aria-hidden="true" /></Link>
      </header>
      <Ladder tiers={tiers} tier={tier} />
      <section aria-labelledby="wl-group">
        <div className="wl-title">
          <h2 id="wl-group">{t('Your group')}</h2>
          <span title={t('Weeks end on Monday at 00:00 UTC')}>{tx('Ends in {0}', <b>{timeLeft(league.endsInSeconds)}</b>)}</span>
        </div>
        {league.joined ? (
          <ol className="wl-rows">
            {rows.map((row, index) => (
              <Fragment key={`${row.rank}-${row.username ?? row.name}`}>
                {promote > 0 && index === promote && <li className="wl-line"><span>{promote === 1 ? t('1st place moves up to {0}', tiers[tier + 1]) : t('Top {0} move up to {1}', promote, tiers[tier + 1])}</span></li>}
                {demote > 0 && index === rows.length - demote && <li className="wl-line"><span>{t('Bottom {0} move down to {1}', demote, tiers[tier - 1])}</span></li>}
                <Lane row={row} top={top} order={index} up={index < promote && row.xp > 0} />
              </Fragment>
            ))}
            {rows.length < MIN_GROUP && <li className="wl-room"><i /><i /><span>{t('Room for {0} more. New typists join as they finish their first run this week.', GROUP_SIZE - rows.length)}</span></li>}
          </ol>
        ) : <p className="wl-empty">{t('Your group fills up with people who type this week. Play once and you’re in.')}</p>}
      </section>
      <footer className="wl-earn">
        <span>{t('Everything you type earns XP')}</span>
        <nav aria-label={t('Earn XP')}>{EARN.map(({ to, label }) => <Link to={to} key={to}>{label} <ArrowRight size={13} aria-hidden="true" /></Link>)}</nav>
      </footer>
    </div>
  );
}
