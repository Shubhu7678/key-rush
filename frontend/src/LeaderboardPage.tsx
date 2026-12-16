import { useEffect, useState, type CSSProperties } from 'react';
import ErrorState from './ErrorState';
import { Link } from 'react-router-dom';
import { ArrowRight, Crown, Globe2 } from 'lucide-react';
import { getLeaderboard, type Account, type LeaderboardRow } from './api';
import { countries, countryFlag, countryName, detectCountry } from './countries';
import { ordinal } from './RaceRecord';
import { PageSkeleton } from './Loading';

const TESTS = [15, 30, 60] as const;

const shortDate = (at: string) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const initial = (name: string) => name.trim().charAt(0).toUpperCase();

function Name({ row }: { row: LeaderboardRow }) {
  return (
    <span className="lbx-name">
      {row.country && <span title={countryName(row.country)}>{countryFlag(row.country)}</span>}
      {row.username ? <Link to={`/u/${row.username}`} title={row.name}>{row.name}</Link> : <span title={row.name}>{row.name}</span>}
      {row.isYou && <small>you</small>}
    </span>
  );
}

/** One step of the podium. An empty place invites the reader to take it. */
function Step({ place, row }: { place: number; row?: LeaderboardRow }) {
  return (
    <li className={`lbx-step lbx-step-${place} ${row ? '' : 'lbx-open'} ${row?.isYou ? 'lbx-mine' : ''}`}>
      <span className="lbx-face">{place === 1 && <Crown size={22} aria-hidden="true" />}{row ? initial(row.name) : '?'}</span>
      {row ? <Name row={row} /> : <span className="lbx-name">Open spot</span>}
      {row
        ? <><span className="lbx-speed"><strong>{Math.round(row.wpm)}</strong> WPM</span><span className="lbx-sub">{Math.round(row.accuracy)}% · {shortDate(row.at)}</span></>
        : <Link to="/" className="lbx-claim">Take it</Link>}
      <span className="lbx-block" aria-label={ordinal(place)}>{place}</span>
    </li>
  );
}

function Row({ row, top, index }: { row: LeaderboardRow; top: number; index: number }) {
  return (
    <li className={row.isYou ? 'lbx-mine' : ''} style={{ '--i': Math.min(index, 12) } as CSSProperties}>
      <span className="lbx-rank">{row.rank}</span>
      <span className="lbx-dot" aria-hidden="true">{initial(row.name)}</span>
      <span className="lbx-who">
        <Name row={row} />
        <span className="lbx-bar" aria-hidden="true"><i style={{ width: `${(row.wpm / top) * 100}%` }} /></span>
      </span>
      <span className="lbx-sub">{Math.round(row.accuracy)}% · {shortDate(row.at)}</span>
      <span className="lbx-speed"><strong>{Math.round(row.wpm)}</strong> WPM</span>
    </li>
  );
}

export default function LeaderboardPage({ user, token }: { user: Account | null; token: string }) {
  const [seconds, setSeconds] = useState<(typeof TESTS)[number]>(30);
  const [period, setPeriod] = useState<'all' | 'week'>('all');
  const [scope, setScope] = useState<string>(() => user?.country ?? detectCountry() ?? 'world');
  const [data, setData] = useState<{ total: number; rows: LeaderboardRow[]; me: LeaderboardRow | null } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError('');
    getLeaderboard(token, { seconds, period, country: scope === 'world' ? null : scope })
      .then((result) => { if (!cancelled) setData(result); })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load the leaderboard.'); });
    return () => { cancelled = true; };
  }, [seconds, period, scope, token, attempt]);

  const place = scope === 'world' ? 'the world' : countryName(scope);
  const yourRow = data?.rows.find((row) => row.isYou) ?? data?.me ?? null;
  const above = yourRow && yourRow.rank > 1 ? data?.rows[yourRow.rank - 2] : undefined;
  const rest = data?.rows.slice(3) ?? [];

  return (
    <div className="game-zone lb-page lbx">
      <header className="lb-header">
        <div>
          <h1>{scope === 'world' ? <Globe2 size={26} /> : <span aria-hidden="true">{countryFlag(scope)}</span>} Fastest typists in {place}</h1>
          <p>Best {seconds}-second test per typist, {period === 'week' ? 'over the last 7 days' : 'of all time'}.{data ? ` ${data.total.toLocaleString()} ranked.` : ''}</p>
        </div>
        <Link to="/" className="primary-button lb-cta">Get on the board <ArrowRight size={16} /></Link>
      </header>

      <div className="lb-controls">
        <div className="segmented-control" role="group" aria-label="Test length">
          {TESTS.map((value) => <button key={value} className={seconds === value ? 'segment-active' : ''} aria-pressed={seconds === value} onClick={() => setSeconds(value)}>{value}s</button>)}
        </div>
        <div className="segmented-control" role="group" aria-label="Time period">
          <button className={period === 'all' ? 'segment-active' : ''} aria-pressed={period === 'all'} onClick={() => setPeriod('all')}>All time</button>
          <button className={period === 'week' ? 'segment-active' : ''} aria-pressed={period === 'week'} onClick={() => setPeriod('week')}>This week</button>
        </div>
        <label className="pg-country lb-scope">
          <span className="visually-hidden">Region</span>
          <Globe2 size={13} aria-hidden="true" />
          <select value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="world">Whole world</option>
            {countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
          </select>
        </label>
      </div>

      {yourRow && (
        <p className="lbx-you">
          <b>{ordinal(yourRow.rank)}</b>
          <span><strong>You’re in {place} with {Math.round(yourRow.wpm)} WPM</strong>
            <small>{above ? `Type ${Math.floor(above.wpm) + 1} WPM to pass ${above.name.split(' ')[0]}.` : yourRow.rank === 1 ? 'You hold the top spot. Keep it.' : 'One faster test moves you up.'}</small></span>
        </p>
      )}
      {!yourRow && data && <p className="lbx-you"><span><strong>{user ? 'You’re not on this board yet' : 'Want your name up here?'}</strong><small>{user ? `One ${seconds}-second test puts you on it.` : 'Sign in and finish a test to appear.'}</small></span></p>}

      <section aria-label="Leaderboard">
        {error && <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />}
        {!data && !error && <div className="pg-card"><PageSkeleton shape="table" label="Loading the leaderboard" /></div>}
        {data && (
          <>
            <ol className="lbx-podium">
              {[2, 1, 3].map((number) => <Step key={`${scope}-${seconds}-${period}-${number}`} place={number} row={data.rows[number - 1]} />)}
            </ol>
            {(rest.length > 0 || data.me) && (
              <ol className="lbx-rows">
                {rest.map((row, index) => <Row row={row} top={data.rows[0].wpm} index={index} key={`${row.rank}-${row.username ?? row.name}`} />)}
                {data.me && <><li className="lbx-gap" aria-hidden="true">⋯</li><Row row={data.me} top={data.rows[0]?.wpm ?? data.me.wpm} index={0} /></>}
              </ol>
            )}
          </>
        )}
      </section>
    </div>
  );
}
