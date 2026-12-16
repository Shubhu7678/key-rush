import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowRight, ChartColumn, Download, Ghost, LayoutDashboard, RotateCcw, Search, ShieldCheck, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { getAdminOverview, type Account, type AdminOverview } from './api';
import { countryFlag, countryName } from './countries';
import { clientId } from './usePresence';
import { PageSkeleton } from './Loading';

const LOG_NAMES: Record<string, string> = { signup: 'Sign-up', login: 'Sign-in', run: 'Run', challenge: 'Challenge' };
function timeAgo(value: string) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'insights', label: 'Insights', icon: ChartColumn },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'guests', label: 'Guests', icon: Ghost },
  { id: 'activity', label: 'Activity', icon: Activity },
] as const;
type SectionId = (typeof SECTIONS)[number]['id'];
const SPEED_BOUNDS = [0, 20, 30, 40, 50, 60, 70, 80, 100];
const number = (value: number) => value.toLocaleString();
const percent = (part: number, whole: number) => (whole ? Math.round(part / whole * 100) : 0);
const shortDate = (value: string) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const MODE_NAMES: Record<string, string> = { time: 'Time test', words: 'Word test', quote: 'Quote test', lesson: 'Lessons', daily: 'Daily challenge', race: 'Races' };

/** This week against the week before, from the daily series. */
function Trend({ series }: { series: number[] }) {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const current = sum(series.slice(-7));
  const previous = sum(series.slice(-14, -7));
  if (current === previous) return <span className="ad-trend">No change vs last week</span>;
  if (!previous) return <span className="ad-trend ad-trend-up"><TrendingUp size={13} /> New this week</span>;
  const change = Math.round((current - previous) / previous * 100);
  return (
    <span className={`ad-trend ${change >= 0 ? 'ad-trend-up' : 'ad-trend-down'}`}>
      {change >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {change > 0 ? '+' : ''}{change}% vs last week
    </span>
  );
}

function Spark({ series }: { series: number[] }) {
  const values = series.slice(-14);
  const max = Math.max(1, ...values);
  return <span className="ad-spark" aria-hidden="true">{values.map((value, index) => <i key={index} style={{ height: `${Math.max(8, value / max * 100)}%` }} className={value ? '' : 'ad-spark-zero'} />)}</span>;
}

function Stat({ label, value, note, series, live }: { label: string; value: string; note: string; series?: number[]; live?: boolean }) {
  return (
    <div className="ad-stat">
      <span className="ad-stat-label">{live && <i className="ad-live" aria-hidden="true" />}{label}</span>
      <div className="ad-stat-main"><strong>{value}</strong>{series && <Spark series={series} />}</div>
      <span className="ad-stat-note">{note}</span>
      {series && <Trend series={series} />}
    </div>
  );
}

const METRICS = [
  { id: 'runs', label: 'Runs' },
  { id: 'activeUsers', label: 'Active users' },
  { id: 'signups', label: 'Sign-ups' },
] as const;

/** One series at a time, picked with the switch, so it never needs a second axis. */
function TrendChart({ daily }: { daily: AdminOverview['daily'] }) {
  const [metric, setMetric] = useState<(typeof METRICS)[number]['id']>('runs');
  const [active, setActive] = useState<number | null>(null);
  const label = METRICS.find((item) => item.id === metric)!.label;
  const max = Math.max(2, ...daily.map((day) => day[metric]));
  const top = max % 2 ? max + 1 : max;
  const shown = active === null ? null : daily[active];
  return (
    <section className="pg-card ad-trend-card" aria-label={`${label} over the last 30 days`}>
      <div className="pg-card-head">
        <h2>Last 30 days <small>{shown ? `${shortDate(shown.date)}: ${number(shown[metric])} ${label.toLowerCase()}` : metric === 'activeUsers' ? 'players per day' : `${number(daily.reduce((total, day) => total + day[metric], 0))} ${label.toLowerCase()}`}</small></h2>
        <div className="ad-switch" role="group" aria-label="Chart metric">
          {METRICS.map((item) => <button type="button" key={item.id} className={metric === item.id ? 'ad-switch-on' : ''} aria-pressed={metric === item.id} onClick={() => setMetric(item.id)}>{item.label}</button>)}
        </div>
      </div>
      <div className="ad-chart">
        <div className="ad-chart-y" aria-hidden="true"><span>{number(top)}</span><span>{number(top / 2)}</span><span>0</span></div>
        <div className="ad-chart-plot" onMouseLeave={() => setActive(null)}>
          {daily.map((day, index) => (
            <button key={day.date} type="button" className="ad-column" aria-label={`${shortDate(day.date)}: ${day[metric]} ${label.toLowerCase()}`} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)}>
              <span style={{ height: `${day[metric] / top * 100}%` }} />
            </button>
          ))}
        </div>
      </div>
      <div className="ad-chart-x">{[0, 7, 14, 21].map((index) => <span key={index}>{shortDate(daily[index].date)}</span>)}<span>Today</span></div>
    </section>
  );
}

function LogList({ logs }: { logs: AdminOverview['logs'] }) {
  if (!logs.length) return <p className="pg-muted">Nothing yet. Sign-ups, sign-ins, runs and challenges will appear here.</p>;
  return (
    <ol className="ad-logs">
      {logs.map((log) => (
        <li key={log.id}>
          <span className={`ad-log-type ad-log-${log.type}`}>{LOG_NAMES[log.type] ?? log.type}</span>
          <span className="ad-log-message" title={log.message}>{log.message}</span>
          <time dateTime={log.at}>{timeAgo(log.at)}</time>
        </li>
      ))}
    </ol>
  );
}

function Bars({ title, note, rows }: { title: string; note?: string; rows: Array<{ label: string; value: number; detail?: string }> }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="pg-card" aria-label={title}>
      <div className="pg-card-head"><h2>{title}</h2>{note && <span>{note}</span>}</div>
      {rows.length === 0 ? <p className="pg-muted">No data yet.</p> : (
        <ul className="ad-bars">
          {rows.map((row) => (
            <li key={row.label}>
              <span className="ad-bar-label">{row.label}</span>
              <span className="pg-bar"><span style={{ width: `${row.value / max * 100}%` }} /></span>
              <span className="ad-bar-value"><strong>{number(row.value)}</strong>{row.detail && <small>{row.detail}</small>}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The four characters this browser shows as, so the admin can tell their own tab from a visitor's. */
function ownId() {
  try {
    return clientId().slice(0, 4);
  } catch {
    return '';
  }
}

const PAGE_NAMES: Record<string, string> = {
  '/': 'Speed test', '/start': 'First test', '/daily': 'Daily challenge', '/game-zone': 'Race', '/league': 'Weekly league', '/leaderboard': 'Leaderboard',
  '/learn': 'Learn to type', '/stats': 'My progress', '/admin': 'Admin', '/login': 'Sign-in page', '/signup': 'Sign-up page',
};
const pageName = (path: string) => PAGE_NAMES[path] ?? (path.startsWith('/u/') ? 'A profile' : path.startsWith('/challenge/') ? 'A challenge' : path);

/** "🇮🇳 Pune, India", or as much of it as is known. */
function place({ country, city }: { country?: string | null; city?: string | null }) {
  if (!country) return '';
  return `${countryFlag(country)} ${city ? `${city}, ` : ''}${countryName(country)}`;
}

function OnlineList({ online }: { online: AdminOverview['online'] }) {
  if (!online.visitors) return null;
  const mine = ownId();
  return (
    <section className="pg-card" aria-label="Who is online">
      <div className="pg-card-head"><h2>Who’s online</h2><span>one per browser · refreshes every 30s</span></div>
      {online.visitors.length === 0 ? <p className="pg-muted">Nobody right now.</p> : (
        <ul className="ad-online">
          {online.visitors.map((visitor) => (
            <li key={`${visitor.id}-${visitor.since}`}>
              <i className="ad-live" aria-hidden="true" />
              <strong>{visitor.name ?? `Guest ${visitor.id}`}</strong>
              {visitor.id === mine && <em>This browser</em>}
              <small>{visitor.name ? 'Signed in' : 'Guest'}{visitor.since ? ` · since ${new Date(visitor.since).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''}</small>
              {visitor.path && <small>On <b>{pageName(visitor.path)}</b></small>}
              {(place(visitor) || visitor.device) && <small>{[place(visitor), [visitor.device, visitor.browser].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')}</small>}
              {!visitor.name && visitor.games !== undefined && <small>{visitor.games ? `${visitor.games} ${visitor.games === 1 ? 'game' : 'games'} · best ${Math.round(visitor.bestWpm ?? 0)} WPM` : 'No games finished yet'}</small>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function guestMode(run: NonNullable<AdminOverview['guests']>['recent'][number]) {
  if (run.mode === 'time') return `${run.timeLimitSeconds}s test`;
  if (run.mode === 'words') return `${run.wordCount}-word test`;
  if (run.mode === 'race') return 'Race';
  if (run.mode === 'lesson') return 'Lesson';
  return MODE_NAMES[run.mode] ?? run.mode;
}

function Guests({ guests, online }: { guests: AdminOverview['guests']; online: AdminOverview['online'] }) {
  if (!guests) return <p className="pg-muted">Restart the backend to start collecting guest games.</p>;
  const here = new Set(online.visitors?.filter((visitor) => !visitor.name).map((visitor) => visitor.id));
  return (
    <>
      <dl className="ad-strip">
        <div><dt>Guest games</dt><dd>{number(guests.runs)}</dd></div>
        <div><dt>Today</dt><dd>{number(guests.today)}</dd></div>
        <div><dt>Guest browsers</dt><dd>{number(guests.players)}</dd></div>
        <div><dt>Average speed</dt><dd>{guests.averageWpm}<small>WPM</small></dd></div>
      </dl>
      <OnlineList online={online} />
      <section className="pg-card" aria-label="Latest guest games">
        <div className="pg-card-head"><h2>Latest guest games</h2><span>newest 50 · kept for 90 days</span></div>
        <div className="ad-table-wrap">
          <table className="lb-table ad-guest-table">
            <thead><tr><th>Guest</th><th>Game</th><th>Speed</th><th>Accuracy</th><th>Played</th></tr></thead>
            <tbody>
              {guests.recent.map((run) => (
                <tr key={run.id}>
                  <td>Guest {run.guest}{here.has(run.guest) && <i className="ad-live ad-live-row" role="img" aria-label="online now" title="Online now" />}{(place(run) || run.device) && <small className="ad-from">{[place(run), run.device].filter(Boolean).join(' · ')}</small>}</td>
                  <td>{guestMode(run)}</td>
                  <td>{Math.round(run.wpm)}</td>
                  <td>{Math.round(run.accuracy)}%</td>
                  <td><time dateTime={run.at}>{timeAgo(run.at)}</time></td>
                </tr>
              ))}
              {guests.recent.length === 0 && <tr><td colSpan={5}>No guest games yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function downloadCsv(users: AdminOverview['recentUsers']) {
  // A leading quote stops spreadsheet apps running a name such as "=HYPERLINK(...)" as a formula.
  const cell = (value: unknown) => `"${String(value ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
  const lines = [['Name', 'Email', 'Username', 'Country', 'Sign-in', 'Joined', 'Runs', 'Best WPM'],
    ...users.map((user) => [user.name, user.email, user.username, user.country, user.google ? 'Google' : 'Email', user.joinedAt, user.runs, user.bestWpm])];
  const url = URL.createObjectURL(new Blob([lines.map((line) => line.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'keyrush-recent-users.csv';
  link.click();
  URL.revokeObjectURL(url);
}

export default function AdminPage({ user, token }: { user: Account | null; token: string }) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [userList, setUserList] = useState<'newest' | 'active'>('newest');
  // The section lives in the URL (#users), so refresh and the back button keep your place.
  const { hash } = useLocation();
  const section: SectionId = SECTIONS.find((item) => `#${item.id}` === hash)?.id ?? 'overview';

  const load = useCallback(() => {
    if (!user?.isAdmin) return;
    setLoading(true);
    setError('');
    getAdminOverview(token)
      .then(setData)
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load the dashboard.'))
      .finally(() => setLoading(false));
  }, [token, user?.isAdmin]);

  useEffect(load, [load]);
  // Keep "online now" honest without pressing Refresh. A hidden tab doesn't need it.
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!user?.isAdmin) {
    return <div className="game-zone"><section className="lobby-record"><div className="lobby-record-empty"><ShieldCheck size={20} /><div><strong>Admin access only.</strong><span>Sign out, then use “Continue with Google” with the admin account.</span></div></div></section></div>;
  }
  if (!data) {
    return <div className="game-zone">{error ? <p className="arena-error" role="alert">{error}</p> : <PageSkeleton shape="dashboard" label="Loading dashboard" />}</div>;
  }

  const { users, runs, funnel, challenges, daily } = data;
  const term = search.trim().toLowerCase();
  const recent = data.recentUsers.filter((item) => !term || `${item.name} ${item.email} ${item.username ?? ''}`.toLowerCase().includes(term));
  const step = (label: string, value: number) => ({ label, value, detail: `${percent(value, funnel.signedUp)}%` });

  return (
    <div className="game-zone pg ad-page">
      <header className="ad-header">
        <h1>Admin dashboard</h1>
        <span title="Days are counted in UTC. User totals leave out guest games; see the Guests tab.">Updated {new Date(data.generatedAt).toLocaleTimeString()} · UTC days</span>
        <button className="secondary-button compact-button" onClick={load} disabled={loading}><RotateCcw size={14} /> {loading ? 'Refreshing…' : 'Refresh'}</button>
      </header>
      {error && <p className="arena-error" role="alert">{error}</p>}
      <div className="ad-layout">
        <nav className="ad-menu" aria-label="Dashboard sections">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <Link key={id} to={{ hash: id }} replace className={section === id ? 'ad-menu-on' : ''} aria-current={section === id ? 'page' : undefined}>
              <Icon size={16} /> {label}
              {id === 'users' && <small>{number(users.total)}</small>}
            </Link>
          ))}
        </nav>
        <div className="ad-content">
          {section === 'overview' && <>
            <section className="ad-stats" aria-label="Key numbers">
              <Stat live label="Online now" value={number(data.online.total)} note={`${number(data.online.signedIn)} signed in · ${number(data.online.guests)} guests`} />
              <Stat label="Total users" value={number(users.total)} note={`+${users.newToday} today · +${users.newWeek} this week`} series={daily.map((day) => day.signups)} />
              <Stat label="Active today" value={number(users.activeToday)} note="typed at least one run" series={daily.map((day) => day.activeUsers)} />
              <Stat label="Runs completed" value={number(runs.total)} note={`${number(runs.today)} today${data.guests ? ` · ${number(data.guests.today)} more by guests` : ''}`} series={daily.map((day) => day.runs)} />
            </section>

            <dl className="ad-strip">
              <div><dt>Active 7 days</dt><dd>{number(users.activeWeek)}<small>{percent(users.activeWeek, users.total)}%</small></dd></div>
              <div><dt>Active 30 days</dt><dd>{number(users.activeMonth)}<small>{percent(users.activeMonth, users.total)}%</small></dd></div>
              <div><dt>Time typed</dt><dd>{(runs.seconds / 3600).toFixed(1)}<small>hours</small></dd></div>
              <div><dt>Average speed</dt><dd>{runs.averageWpm}<small>WPM</small></dd></div>
              <div><dt>Accuracy</dt><dd>{runs.averageAccuracy}<small>%</small></dd></div>
              <div><dt>Race results</dt><dd>{number(runs.races)}</dd></div>
              <div><dt>Challenge links</dt><dd>{number(challenges.created)}<small>{number(challenges.plays)} plays</small></dd></div>
            </dl>

            <OnlineList online={data.online} />

            <div className="ad-split">
              <TrendChart daily={daily} />
              <section className="pg-card ad-feed" aria-label="Recent activity">
                <div className="pg-card-head"><h2>Recent activity</h2><Link to={{ hash: 'activity' }} replace className="lobby-record-link">View all <ArrowRight size={13} /></Link></div>
                <LogList logs={data.logs.slice(0, 7)} />
              </section>
            </div>

            <div className="ad-grid ad-grid-three">
              <Bars title="Do people stick?" note="of sign-ups" rows={[step('Signed up', funnel.signedUp), step('Finished 1 run', funnel.playedOnce), step('Finished 5 runs', funnel.playedFive), step('Returned later', funnel.cameBack)]} />
              <Bars title="What they play" rows={data.modes.slice(0, 4).map((mode) => ({ label: MODE_NAMES[mode.label] ?? mode.label, value: mode.count, detail: `${percent(mode.count, runs.total)}%` }))} />
              <Bars title="Top countries" rows={data.countries.slice(0, 4).map((item) => ({ label: item.code ? `${countryFlag(item.code)} ${countryName(item.code)}` : 'Unknown', value: item.count, detail: `${percent(item.count, users.total)}%` }))} />
            </div>
          </>}
          {section === 'insights' && (
          <div className="ad-grid">
            <Bars title="Do people stick?" note="share of sign-ups" rows={[step('Signed up', funnel.signedUp), step('Finished 1 run', funnel.playedOnce), step('Finished 5 runs', funnel.playedFive), step('Returned later', funnel.cameBack)]} />
            <Bars title="What they play" rows={data.modes.map((mode) => ({ label: MODE_NAMES[mode.label] ?? mode.label, value: mode.count, detail: `${percent(mode.count, runs.total)}%` }))} />
            <Bars title="Countries" rows={data.countries.slice(0, 8).map((item) => ({ label: item.code ? `${countryFlag(item.code)} ${countryName(item.code)}` : 'Unknown', value: item.count, detail: `${percent(item.count, users.total)}%` }))} />
            <Bars title="Best speed per user" note="users by WPM" rows={SPEED_BOUNDS.map((from, index) => ({
              label: index === SPEED_BOUNDS.length - 1 ? `${from}+` : `${from}–${SPEED_BOUNDS[index + 1] - 1}`,
              value: data.speeds.find((item) => item.from === from)?.count ?? 0,
            }))} />
            <Bars title="How they sign in" rows={data.providers.map((item) => ({ label: item.label, value: item.count, detail: `${percent(item.count, users.total)}%` }))} />
            <Bars title="Challenge links" note="sharing" rows={[{ label: 'Created', value: challenges.created }, { label: 'Times played', value: challenges.plays }, { label: 'Challenger beaten', value: challenges.beaten }]} />
          </div>
          )}
          {section === 'users' && (
          <section className="pg-card" aria-label="Users">
            <div className="pg-card-head">
              <div className="ad-switch" role="group" aria-label="Which users">
                <button type="button" className={userList === 'newest' ? 'ad-switch-on' : ''} aria-pressed={userList === 'newest'} onClick={() => setUserList('newest')}>Newest</button>
                <button type="button" className={userList === 'active' ? 'ad-switch-on' : ''} aria-pressed={userList === 'active'} onClick={() => setUserList('active')}>Most active</button>
              </div>
              {userList === 'newest' && (
                <div className="ad-tools">
                  <label className="ad-search"><Search size={13} aria-hidden="true" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search these" aria-label="Search newest users" /></label>
                  <button className="secondary-button compact-button" onClick={() => downloadCsv(recent)}><Download size={14} /> CSV</button>
                </div>
              )}
            </div>
            {userList === 'newest' ? (
            <div className="ad-table-wrap">
              <table className="lb-table">
                <thead><tr><th>User</th><th>Country</th><th>Sign-in</th><th>Joined</th><th>Runs</th><th>Best</th></tr></thead>
                <tbody>
                  {recent.map((item) => (
                    <tr key={item.id}>
                      <td className="ad-user"><strong>{item.name}</strong><small>{item.email}</small></td>
                      <td>{item.country ? `${countryFlag(item.country)} ${item.country}` : '–'}</td>
                      <td>{item.google ? 'Google' : 'Email'}</td>
                      <td>{shortDate(item.joinedAt)}</td>
                      <td>{number(item.runs)}</td>
                      <td>{item.runs ? `${Math.round(item.bestWpm)}` : '–'}</td>
                    </tr>
                  ))}
                  {recent.length === 0 && <tr><td colSpan={6}>No matching users.</td></tr>}
                </tbody>
              </table>
            </div>
            ) : (
            <div className="ad-table-wrap">
              <table className="lb-table">
                <thead><tr><th>User</th><th>Runs</th><th>Best</th><th>Time typed</th><th>Last active</th></tr></thead>
                <tbody>
                  {data.topUsers.map((item) => (
                    <tr key={item.id}>
                      <td className="ad-user"><strong>{item.name}</strong><small>{item.email}</small></td>
                      <td>{number(item.runs)}</td>
                      <td>{Math.round(item.bestWpm)}</td>
                      <td>{Math.round(item.seconds / 60)}m</td>
                      <td>{shortDate(item.lastActive)}</td>
                    </tr>
                  ))}
                  {data.topUsers.length === 0 && <tr><td colSpan={5}>No runs yet.</td></tr>}
                </tbody>
              </table>
            </div>
            )}
          </section>
          )}
          {section === 'guests' && <Guests guests={data.guests} online={data.online} />}
          {section === 'activity' && (
          <section className="pg-card" aria-label="Latest activity">
            <div className="pg-card-head"><h2>Latest activity</h2><span>last 20 events, older ones are deleted</span></div>
              <LogList logs={data.logs} />
          </section>
          )}
        </div>
      </div>
    </div>
  );
}
