import { useEffect, useState } from 'react';
import ErrorState from './ErrorState';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Globe2, Link2 } from 'lucide-react';
import { getLeaderboard, type Account, type LeaderboardRow } from './api';
import { countries, countryFlag, countryName, detectCountry } from './countries';
import { PageSkeleton } from './Loading';

const TESTS = [15, 30, 60] as const;

const shortDate = (at: string) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const initial = (name: string) => name.trim().charAt(0).toUpperCase();

function Row({ row }: { row: LeaderboardRow }) {
  return (
    <li className={row.isYou ? 'lbt-mine' : ''}>
      <span className="lbt-rank">{row.rank}</span>
      <span className="lbt-who">
        <span className="lbt-face" aria-hidden="true">{initial(row.name)}</span>
        <span className="lbt-name">
          {row.country && <span title={countryName(row.country)}>{countryFlag(row.country)}</span>}
          {row.username ? <Link to={`/u/${row.username}`} title={row.name}>{row.name}</Link> : <span className="lbt-text" title={row.name}>{row.name}</span>}
          {row.isYou && <small>You</small>}
        </span>
      </span>
      <span className="lbt-num"><strong>{Math.round(row.wpm)}</strong> wpm</span>
      <span className="lbt-num lbt-extra">{Math.round(row.accuracy)}%</span>
      <span className="lbt-num lbt-extra">{shortDate(row.at)}</span>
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
  const [invite, setInvite] = useState<'idle' | 'copied' | 'manual'>('idle');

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
  // A short board shows the places still open, up to five.
  const openRanks = data && !data.me ? [1, 2, 3, 4, 5].filter((rank) => rank > data.rows.length) : [];
  const inviteUrl = `${window.location.origin}/leaderboard`;

  function copyInvite() {
    if (!navigator.clipboard) return setInvite('manual');
    navigator.clipboard.writeText(inviteUrl).then(() => setInvite('copied'), () => setInvite('manual'));
  }

  return (
    <div className="game-zone lb-page lbt">
      <header className="lb-header">
        <div>
          <h1>{scope === 'world' ? <Globe2 size={26} /> : <span aria-hidden="true">{countryFlag(scope)}</span>} Leaderboard</h1>
          <p>Best {seconds}-second test per typist in {place}, {period === 'week' ? 'over the last 7 days' : 'of all time'}.</p>
        </div>
        <div className="lbt-action">
          <Link to={user ? '/' : '/signup'} className="primary-button lb-cta">{yourRow ? 'Beat your best' : 'Get on the board'} <ArrowRight size={16} /></Link>
          {above && <small>Type {Math.floor(above.wpm) + 1} wpm to pass {above.name.split(' ')[0]}</small>}
        </div>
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
        {data && <span className="lbt-count">{data.total.toLocaleString()} {data.total === 1 ? 'typist' : 'typists'} ranked</span>}
      </div>

      <section aria-label="Leaderboard">
        {error && <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />}
        {!data && !error && <div className="pg-card"><PageSkeleton shape="table" label="Loading the leaderboard" /></div>}
        {data && (
          <div className="lbt-table">
            <div className="lbt-head" aria-hidden="true"><span>Rank</span><span>Typist</span><span>Speed</span><span>Accuracy</span><span>Date</span></div>
            <ol className="lbt-rows">
              {data.rows.map((row) => <Row row={row} key={`${row.rank}-${row.username ?? row.name}`} />)}
              {openRanks.map((rank) => <li className="lbt-vacant" key={rank}><span className="lbt-rank">{rank}</span><span className="lbt-who"><span className="lbt-face" aria-hidden="true" />Waiting for a typist</span></li>)}
              {data.me && <><li className="lbt-skip" aria-hidden="true">⋯</li><Row row={data.me} /></>}
            </ol>
          </div>
        )}
      </section>

      {data && (
        <section className="lbt-invite" aria-labelledby="lbt-invite">
          <div>
            <h2 id="lbt-invite">{data.total < 5 ? 'It’s quiet at the top' : 'Know someone faster?'}</h2>
            <p>{invite === 'manual' ? `Copy this link: ${inviteUrl}` : 'Invite a friend and see who types faster.'}</p>
          </div>
          <button type="button" className="secondary-button" onClick={copyInvite}>
            {invite === 'copied' ? <><Check size={15} /> Link copied</> : <><Link2 size={15} /> Copy invite link</>}
          </button>
        </section>
      )}
    </div>
  );
}
