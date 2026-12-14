import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Crown, Globe2 } from 'lucide-react';
import { getLeaderboard, type Account, type LeaderboardRow } from './api';
import { countries, countryFlag, countryName, detectCountry } from './countries';
import { ordinal } from './RaceRecord';
import { PageSkeleton } from './Loading';

const TESTS = [15, 30, 60] as const;

function Row({ row }: { row: LeaderboardRow }) {
  const name = <>{row.country && <span className="lb-flag" title={countryName(row.country)}>{countryFlag(row.country)}</span>}{row.name}</>;
  return (
    <tr className={`${row.isYou ? 'lb-you' : ''} ${row.rank <= 3 ? `lb-top lb-top-${row.rank}` : ''}`}>
      <td className="lb-rank">{row.rank === 1 ? <Crown size={16} aria-label="1st" /> : ordinal(row.rank)}</td>
      <th scope="row" className="lb-name">{row.username ? <Link to={`/u/${row.username}`}>{name}</Link> : <span>{name}</span>}{row.isYou && <small>you</small>}</th>
      <td className="lb-wpm"><strong>{Math.round(row.wpm)}</strong> wpm</td>
      <td className="lb-acc">{Math.round(row.accuracy)}%</td>
      <td className="lb-date">{new Date(row.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</td>
    </tr>
  );
}

export default function LeaderboardPage({ user, token }: { user: Account | null; token: string }) {
  const [seconds, setSeconds] = useState<(typeof TESTS)[number]>(30);
  const [period, setPeriod] = useState<'all' | 'week'>('all');
  const [scope, setScope] = useState<string>(() => user?.country ?? detectCountry() ?? 'world');
  const [data, setData] = useState<{ total: number; rows: LeaderboardRow[]; me: LeaderboardRow | null } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError('');
    getLeaderboard(token, { seconds, period, country: scope === 'world' ? null : scope })
      .then((result) => { if (!cancelled) setData(result); })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'Could not load the leaderboard.'); });
    return () => { cancelled = true; };
  }, [seconds, period, scope, token]);

  const place = scope === 'world' ? 'the world' : countryName(scope);
  const yourRow = data?.rows.find((row) => row.isYou) ?? data?.me ?? null;

  return (
    <div className="game-zone lb-page">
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

      {yourRow && <p className="lb-yours">You’re <strong>{ordinal(yourRow.rank)}</strong> in {place} with <strong>{Math.round(yourRow.wpm)} WPM</strong>.</p>}
      {!yourRow && data && <p className="lb-yours">{user ? `You’re not on this board yet. One ${seconds}-second test puts you on it.` : 'Sign in and finish a test to see your name here.'}</p>}

      <section className="pg-card lb-card" aria-label="Leaderboard">
        {error && <p className="arena-error" role="alert">{error}</p>}
        {!data && !error && <PageSkeleton shape="table" label="Loading the leaderboard" />}
        {data && data.rows.length === 0 && <p className="pg-muted">Nobody here yet. Finish a {seconds}-second test and take the top spot.</p>}
        {data && data.rows.length > 0 && (
          <table className="lb-table">
            <thead><tr><th scope="col">#</th><th scope="col">Typist</th><th scope="col">Speed</th><th scope="col" className="lb-acc">Accuracy</th><th scope="col" className="lb-date">Date</th></tr></thead>
            <tbody>
              {data.rows.map((row) => <Row row={row} key={`${row.rank}-${row.username ?? row.name}`} />)}
              {data.me && <><tr className="lb-gap" aria-hidden="true"><td colSpan={5}>⋯</td></tr><Row row={data.me} /></>}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
