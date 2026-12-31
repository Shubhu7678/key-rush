import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ChartColumn, Download, Ghost, LayoutDashboard, RotateCcw, Search, ShieldCheck, Users } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { getAdminOverview, type Account, type AdminOverview } from './api';
import { countryFlag, countryName } from './countries';
import { clientId } from './usePresence';
import { timeAgo } from './visits';
import VisitList, { RecentVisits } from './VisitList';
import { PageSkeleton } from './Loading';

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
const MODE_NAMES: Record<string, string> = { time: 'Time test', words: 'Word test', quote: 'Quote test', lesson: 'Lessons', daily: 'Daily challenge', race: 'Races', exam: 'Exam practice', own: 'Own text' };

function Stat({ label, value, note, live }: { label: string; value: string; note: string; live?: boolean }) {
  return (
    <div>
      <dt>{live && <i className="ad-live" aria-hidden="true" />}{label}</dt>
      <dd>{value}</dd>
      <small>{note}</small>
    </div>
  );
}

const average = (values: number[]) => (values.length ? Math.round(values.reduce((total, value) => total + value, 0) / values.length) : 0);
const plural = (value: number, one: string, many = `${one}s`) => `${number(value)} ${value === 1 ? one : many}`;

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
  // A new site has empty weeks at the start: begin at the first day with anything on it, but show at least two weeks.
  const first = daily.findIndex((day) => day.runs + day.activeUsers + day.signups > 0);
  const days = daily.slice(Math.min(first < 0 ? daily.length : first, daily.length - 14));
  const max = Math.max(2, ...days.map((day) => day[metric]));
  const top = max % 2 ? max + 1 : max;
  const shown = active === null ? null : days[active];
  const step = Math.ceil(days.length / 5);
  return (
    <section className="pg-card ad-trend-card" aria-label={`${label} over the last ${days.length} days`}>
      <div className="pg-card-head">
        <h2>Last {days.length} days <small>{shown ? `${shortDate(shown.date)}: ${number(shown[metric])} ${label.toLowerCase()}` : metric === 'activeUsers' ? 'players per day' : `${number(days.reduce((total, day) => total + day[metric], 0))} ${label.toLowerCase()}`}</small></h2>
        <div className="ad-tabs" role="group" aria-label="Chart metric">
          {METRICS.map((item) => <button type="button" key={item.id} aria-pressed={metric === item.id} onClick={() => setMetric(item.id)}>{item.label}</button>)}
        </div>
      </div>
      <div className="ad-chart">
        <div className="ad-chart-y" aria-hidden="true"><span>{number(top)}</span><span>{number(top / 2)}</span><span>0</span></div>
        <div className="ad-chart-plot" onMouseLeave={() => setActive(null)}>
          {days.map((day, index) => (
            <button key={day.date} type="button" className="ad-column" aria-label={`${shortDate(day.date)}: ${day[metric]} ${label.toLowerCase()}`} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}>
              <span style={{ height: `${day[metric] / top * 100}%` }} />
              {/* labels count back from today, so the last one always is today */}
              {(days.length - 1 - index) % step === 0 && <small aria-hidden="true">{index === days.length - 1 ? 'Today' : shortDate(day.date)}</small>}
            </button>
          ))}
        </div>
      </div>
    </section>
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
  '/': 'Speed test', '/start': 'First test', '/daily': 'Daily challenge', '/exam': 'Exam practice', '/own-text': 'Own text', '/friends': 'Friends', '/room': 'Race room', '/privacy': 'Privacy', '/game-zone': 'Race', '/league': 'Weekly league', '/leaderboard': 'Leaderboard',
  '/learn': 'Learn to type', '/stats': 'My progress', '/admin': 'Admin', '/login': 'Sign-in page', '/signup': 'Sign-up page', '/forgot': 'Forgot password', '/reset': 'New password',
};
const pageName = (path: string) => PAGE_NAMES[path] ?? (path.startsWith('/u/') ? 'A profile' : path.startsWith('/challenge/') ? 'A challenge' : path);

/** "🇮🇳 Pune, India", or as much of it as is known. */
function place({ country, city }: { country?: string | null; city?: string | null }) {
  if (!country) return '';
  return `${countryFlag(country)} ${city ? `${city}, ` : ''}${countryName(country)}`;
}

function OnlineList({ online, limit = Infinity }: { online: AdminOverview['online']; limit?: number }) {
  if (!online.visitors) return null;
  const mine = ownId();
  const hidden = online.visitors.length - limit;
  return (
    <section className="pg-card" aria-label="Who is online">
      <div className="pg-card-head"><h2>Who’s online</h2><span title="One row per browser">Updates every 30 seconds</span></div>
      {online.visitors.length === 0 ? <p className="pg-muted">Nobody right now.</p> : (
        <ul className="ad-online">
          {online.visitors.slice(0, limit).map((visitor) => (
            <li key={`${visitor.id}-${visitor.since}`}>
              <span className="ad-online-who"><i className="ad-live" aria-hidden="true" /><b>{visitor.name ?? `Guest ${visitor.id}`}</b>{visitor.id === mine && <small>This browser</small>}</span>
              <span>{visitor.path && <>On <b>{pageName(visitor.path)}</b></>}</span>
              <span>{[place(visitor), [visitor.device, visitor.browser].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</span>
              <span>{!visitor.name && (visitor.games ? `${plural(visitor.games, 'game')}, best ${Math.round(visitor.bestWpm ?? 0)} wpm` : 'No games yet')}</span>
              <time dateTime={visitor.since ?? undefined}>{visitor.since && `Since ${new Date(visitor.since).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}</time>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <p className="ad-more">And {number(hidden)} more</p>}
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
      <dl className="ad-strip ad-strip-top">
        <div><dt>Guest games</dt><dd>{number(guests.runs)}</dd></div>
        <div><dt>Today</dt><dd>{number(guests.today)}</dd></div>
        <div><dt>Guest browsers</dt><dd>{number(guests.players)}</dd></div>
        <div><dt>Average speed</dt><dd>{guests.averageWpm}<small>wpm</small></dd></div>
      </dl>
      <OnlineList online={online} />
      <section className="pg-card" aria-label="Latest guest games">
        <div className="pg-card-head"><h2>Latest guest games</h2><span>Newest 50, kept for 90 days</span></div>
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
  // On a phone the tabs scroll sideways: bring the chosen one into view, without moving the page.
  const menu = useRef<HTMLElement>(null);
  const ready = data !== null;
  useEffect(() => {
    const tab = menu.current?.querySelector<HTMLElement>('[aria-current]');
    if (menu.current && tab) menu.current.scrollLeft = tab.offsetLeft - menu.current.offsetLeft - 40;
  }, [section, ready]);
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
  // What a normal day looks like: the seven full days before today.
  const usual = daily.slice(-8, -1);
  const term = search.trim().toLowerCase();
  const recent = data.recentUsers.filter((item) => !term || `${item.name} ${item.email} ${item.username ?? ''}`.toLowerCase().includes(term));
  const step = (label: string, value: number) => ({ label, value, detail: `${percent(value, funnel.signedUp)}%` });

  return (
    <div className="game-zone pg ad-page">
      <header className="ad-header">
        <h1>Admin dashboard</h1>
        <span title="Days are counted in UTC. User totals leave out guest games; see the Guests tab.">Updated {new Date(data.generatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
        <button className="secondary-button compact-button" onClick={load} disabled={loading}><RotateCcw size={14} /> {loading ? 'Refreshing…' : 'Refresh'}</button>
      </header>
      {error && <p className="arena-error" role="alert">{error}</p>}
        <nav ref={menu} className="ad-tabs ad-menu" aria-label="Dashboard sections">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <Link key={id} to={{ hash: id }} replace aria-current={section === id ? 'page' : undefined}>
              <Icon size={16} aria-hidden="true" /> {label}
              {id === 'users' && <small>{number(users.total)}</small>}
            </Link>
          ))}
        </nav>
        <div className="ad-content">
          {section === 'overview' && <>
            <dl className="ad-now" aria-label="Right now">
              <Stat live label="Online now" value={number(data.online.total)} note={`${number(data.online.signedIn)} signed in, ${plural(data.online.guests, 'guest')}`} />
              <Stat label="Players today" value={number(users.activeToday)} note={`About ${number(average(usual.map((day) => day.activeUsers)))} on a usual day`} />
              <Stat label="Runs today" value={number(runs.today)} note={`About ${number(average(usual.map((day) => day.runs)))} on a usual day${data.guests?.today ? `, ${number(data.guests.today)} more by guests` : ''}`} />
              <Stat label="New this week" value={number(users.newWeek)} note={`${plural(users.total, 'user')} in total`} />
            </dl>

            <div className="ad-split">
              <TrendChart daily={daily} />
              <RecentVisits logs={data.logs} me={user.id} />
            </div>

            <OnlineList online={data.online} limit={8} />

            <section className="pg-card" aria-label="All time">
              <div className="pg-card-head"><h2>All time</h2></div>
              <dl className="ad-strip">
                <div><dt>Runs</dt><dd>{number(runs.total)}</dd></div>
                <div><dt>Time typed</dt><dd>{(runs.seconds / 3600).toFixed(1)}<small>hours</small></dd></div>
                <div><dt>Average speed</dt><dd>{runs.averageWpm}<small>wpm</small></dd></div>
                <div><dt>Accuracy</dt><dd>{runs.averageAccuracy}%</dd></div>
                <div><dt>Races</dt><dd>{number(runs.races)}</dd></div>
                <div><dt>Challenge links</dt><dd>{number(challenges.created)}<small>{plural(challenges.plays, 'play')}</small></dd></div>
                <div><dt>Active in 7 days</dt><dd>{number(users.activeWeek)}<small>of {number(users.total)}</small></dd></div>
                <div><dt>Active in 30 days</dt><dd>{number(users.activeMonth)}<small>of {number(users.total)}</small></dd></div>
              </dl>
            </section>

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
              <div className="ad-tabs" role="group" aria-label="Which users">
                <button type="button" aria-pressed={userList === 'newest'} onClick={() => setUserList('newest')}>Newest</button>
                <button type="button" aria-pressed={userList === 'active'} onClick={() => setUserList('active')}>Most active</button>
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
          <VisitList logs={data.logs} me={user.id} />
          )}
        </div>
    </div>
  );
}
