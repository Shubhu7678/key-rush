import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Globe2, Link2 } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { getLeaderboard, knownLeaderboard, type Account, type LeaderboardRow } from '../../api';
import ErrorState from '../../components/ErrorState';
import Lane from '../../components/Lane';
import { PageSkeleton } from '../../components/Loading';
import { DRAW_ALL, useVisibleRows } from '../../hooks/useVisibleRows';
import { countries, countryFlag, countryName, detectCountry } from '../../lib/countries';

const TESTS = [15, 30, 60] as const;
/** Someone stepping through countries or tests gets the one they stop at, not every one on the way. */
const SETTLE_MS = 250;
const keyOf = (row: LeaderboardRow) => row.username ?? `${row.rank}-${row.name}`;

export default function LeaderboardPage({ user, token }: { user: Account | null; token: string }) {
  // Someone who just signed up to see their rank arrives with the test they took.
  const { state } = useLocation();
  const [seconds, setSeconds] = useState<(typeof TESTS)[number]>(() => TESTS.find((test) => test === (state as { seconds?: number } | null)?.seconds) ?? 30);
  const [period, setPeriod] = useState<'all' | 'week'>('all');
  const [scope, setScope] = useState<string>(() => user?.country ?? detectCountry() ?? 'world');
  const [data, setData] = useState(() => knownLeaderboard(token, { seconds, period, country: scope === 'world' ? null : scope }));
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [invite, setInvite] = useState<'idle' | 'copied' | 'manual'>('idle');

  // The pages after the first one. They belong to one board, so another board starts without them.
  const [more, setMore] = useState<LeaderboardRow[]>([]);
  const [asking, setAsking] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const board = useRef(0);
  const nextPage = useRef<AbortController | null>(null);
  const shown = useRef(data);
  shown.current = data;

  useEffect(() => {
    let cancelled = false;
    const stop = new AbortController();
    nextPage.current?.abort();
    board.current += 1;
    setMore([]);
    setAsking(false);
    setMoreFailed(false);
    // The board on screen stays (dimmed) until the new one arrives, so a change of filter does not flash.
    const query = { seconds, period, country: scope === 'world' ? null : scope };
    const before = knownLeaderboard(token, query);
    if (before) setData(before);
    setLoading(!before);
    setError('');
    const load = () => getLeaderboard(token, query, stop.signal)
      .then((result) => { if (!cancelled) { setData(result); setLoading(false); } })
      .catch((reason) => { if (!cancelled) { setData(null); setLoading(false); setError(reason instanceof Error ? reason.message : 'Could not load the leaderboard.'); } });
    // Nothing on screen yet: then there is no reason to wait.
    const timer = window.setTimeout(() => void load(), shown.current ? SETTLE_MS : 0);
    return () => { cancelled = true; stop.abort(); nextPage.current?.abort(); window.clearTimeout(timer); };
  }, [seconds, period, scope, token, attempt]);

  const rows = data ? [...data.rows, ...more] : [];
  const { list, from, to, before, after } = useVisibleRows<HTMLOListElement>(rows.length);
  // Places can shift between two pages, so the next one starts after the last place on screen.
  const reached = rows.length ? rows[rows.length - 1].rank : 0;
  const yourRow = rows.find((row) => row.isYou) ?? data?.me ?? null;

  function showMore() {
    const mine = board.current;
    // Someone who was overtaken meanwhile is on the next page as well.
    const have = new Set(rows.map(keyOf));
    nextPage.current = new AbortController();
    setAsking(true);
    setMoreFailed(false);
    getLeaderboard(token, { seconds, period, country: scope === 'world' ? null : scope, from: reached }, nextPage.current.signal).then((next) => {
      if (mine === board.current) setMore([...more, ...next.rows.filter((row) => row.rank > reached && !have.has(keyOf(row)))]);
    }).catch(() => { if (mine === board.current) setMoreFailed(true); }).finally(() => { if (mine === board.current) setAsking(false); });
  }

  const place = scope === 'world' ? 'the world' : countryName(scope);
  const above = yourRow && yourRow.rank > 1 ? rows.find((row) => row.rank === yourRow.rank - 1) : undefined;
  const top = Math.max(1, data?.rows[0]?.wpm ?? 1);
  const inviteUrl = `${window.location.origin}/leaderboard`;

  function standing() {
    if (!data) return '\u00a0';
    if (!yourRow) return `Finish a ${seconds}-second test to join`;
    if (above) return `Type ${Math.floor(above.wpm) + 1} wpm to pass ${above.name.split(' ')[0]}`;
    if (yourRow.rank > 1) return `You are number ${yourRow.rank.toLocaleString()} of ${data.total.toLocaleString()}`;
    const lead = data.rows[1] ? Math.round(yourRow.wpm) - Math.round(data.rows[1].wpm) : 0;
    return lead > 0 ? `${lead} wpm ahead of ${data.rows[1].name.split(' ')[0]}` : 'You are in the lead';
  }

  function copyInvite() {
    if (!navigator.clipboard) return setInvite('manual');
    navigator.clipboard.writeText(inviteUrl).then(() => setInvite('copied'), () => setInvite('manual'));
  }

  return (
    <div className="game-zone lb-page lbt">
      <header className="lb-header">
        <div>
          <h1>Leaderboard</h1>
          <p>Best {seconds}-second test per typist in {place}, {period === 'week' ? 'over the last 7 days' : 'of all time'}.</p>
        </div>
        <div className="lbt-action">
          <Link to={user ? '/' : '/signup'} className="primary-button lb-cta">{yourRow ? 'Beat your best' : 'Get on the board'} <ArrowRight size={16} /></Link>
          {/* always one line, so the page holds still between boards */}
          <small>{standing()}</small>
        </div>
      </header>

      <div className="lbt-settings">
        <div role="group" aria-label="Test length" className="lbt-tests">
          {TESTS.map((value) => <button type="button" key={value} data-label={`${value}s`} aria-pressed={seconds === value} aria-label={`${value} seconds`} onClick={() => setSeconds(value)}>{value}s</button>)}
        </div>
        <div role="group" aria-label="Time period">
          <button type="button" data-label="All time" aria-pressed={period === 'all'} onClick={() => setPeriod('all')}>All time</button>
          <button type="button" data-label="This week" aria-pressed={period === 'week'} onClick={() => setPeriod('week')}>This week</button>
        </div>
        <label className="lbt-scope">
          <span className="visually-hidden">Region</span>
          {scope === 'world' ? <Globe2 size={15} aria-hidden="true" /> : <span aria-hidden="true">{countryFlag(scope)}</span>}
          <select value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="world">Whole world</option>
            {countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
        {data && data.total >= 10 && <span className="lbt-count">{data.total.toLocaleString()} typists ranked</span>}
      </div>

      <section aria-label="Leaderboard" aria-busy={loading} className={loading && data ? 'lbt-loading' : ''}>
        {data && data.rows.length === 0 && <p className="lbt-none">No times on this board yet. Yours could be the first.</p>}
        {error && <ErrorState message={error} onRetry={() => setAttempt((value) => value + 1)} />}
        {!data && !error && <PageSkeleton shape="table" label="Loading the leaderboard" />}
        {data && data.rows.length > 0 && (
          <ol ref={list} className={`lbt-rows ${rows.length > DRAW_ALL ? 'lbt-long' : ''}`}>
            {before > 0 && <li className="lbt-gap" aria-hidden="true" style={{ height: before }} />}
            {rows.slice(from, to).map((row, index) => <Lane row={row} top={top} order={from + index} of={data.total} showFlag={scope === 'world'} key={keyOf(row)} />)}
            {after > 0 && <li className="lbt-gap" aria-hidden="true" style={{ height: after }} />}
            {data.me && data.me.rank > reached && <><li className="lbt-skip" aria-hidden="true">⋯</li><Lane row={data.me} top={top} order={rows.length} of={data.total} showFlag={scope === 'world'} /></>}
          </ol>
        )}
      </section>

      {data && !error && reached < data.total && rows.length > 0 && (
        <div className="lbt-more">
          <button type="button" className="secondary-button" disabled={asking} onClick={showMore}>{asking ? 'Loading…' : `Show ${Math.min(50, data.total - reached)} more`}</button>
          <span role={moreFailed ? 'alert' : undefined}>{moreFailed ? 'That did not load. Try again.' : `${reached.toLocaleString()} of ${data.total.toLocaleString()}`}</span>
        </div>
      )}

      {data && (
        <section className="lbt-invite" aria-labelledby="lbt-invite">
          <p id="lbt-invite">{invite === 'manual' ? `Copy this link: ${inviteUrl}` : 'Know someone faster? Invite them and see.'}</p>
          <button type="button" onClick={copyInvite}>
            {invite === 'copied' ? <><Check size={15} /> Link copied</> : <><Link2 size={15} /> Copy invite link</>}
          </button>
        </section>
      )}
    </div>
  );
}
