import { useEffect, useState } from 'react';
import { getUsage, type Usage } from './api';

const KINDS: Record<string, string> = {
  auth: 'Signing in and profile', sessions: 'Results and progress', races: 'Live races', rooms: 'Rooms with friends', invites: 'Race invites', presence: 'Who is online',
  friends: 'Friends', daily: 'Daily challenge', leagues: 'Weekly league', public: 'Leaderboard and profiles', challenges: 'Challenge links', certificates: 'Certificates',
  guests: 'Guest results', admin: 'This dashboard', errors: 'Problem reports', other: 'Something else',
};
const number = (value: number) => value.toLocaleString();

/** How many calls each person made to the server in the last seven days. `updated` changes when the dashboard is refreshed. */
export default function AdminUsage({ token, updated }: { token: string; updated: string }) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stopped = false;
    const stop = new AbortController();
    getUsage(token, stop.signal).then((value) => { if (!stopped) { setUsage(value); setFailed(false); } }).catch(() => { if (!stopped) setFailed(true); });
    return () => { stopped = true; stop.abort(); };
  }, [token, updated]);

  if (!usage) return failed ? <p className="arena-error" role="alert">Could not load the calls. Press Refresh to try again.</p> : <p className="pb-none">Loading…</p>;
  const { all, guests, people } = usage;
  const most = Math.max(1, ...all.kinds.map((item) => item.count));
  return (
    <>
      <dl className="ad-strip ad-strip-top" aria-label="Calls to the server">
        <div><dt>Calls today</dt><dd>{number(all.today)}</dd></div>
        <div><dt>Last 7 days</dt><dd>{number(all.week)}</dd></div>
        <div><dt>By guests, 7 days</dt><dd>{number(guests.week)}</dd></div>
        <div><dt>Refused, too many</dt><dd>{number(all.refused)}</dd></div>
      </dl>
      <section className="pg-card" aria-label="Calls by person">
        <div className="pg-card-head"><h2>Calls by person</h2><span>last 7 days</span></div>
        {people.length === 0 ? <p className="pb-none">Nobody who is signed in has made a call yet.</p> : (
          <div className="ad-table-wrap">
            <table className="lb-table us-table">
              <thead><tr><th>User</th><th>Today</th><th>7 days</th><th>Mostly for</th><th>Refused</th></tr></thead>
              <tbody>
                {people.map((item) => (
                  <tr key={item.id}>
                    <td className="ad-user"><strong>{item.name}</strong><small>{item.email}</small></td>
                    <td>{number(item.today)}</td>
                    <td>{number(item.week)}</td>
                    <td>{item.kinds[0] ? KINDS[item.kinds[0].kind] ?? item.kinds[0].kind : '–'}</td>
                    <td>{item.refused ? number(item.refused) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="pg-card" aria-label="What the calls are for">
        <div className="pg-card-head"><h2>What the calls are for</h2><span>everyone, last 7 days</span></div>
        <ul className="ad-bars us-bars">
          {all.kinds.map((item) => (
            <li key={item.kind}>
              <span className="ad-bar-label">{KINDS[item.kind] ?? item.kind}</span>
              <span className="pg-bar"><span style={{ width: `${item.count / most * 100}%` }} /></span>
              <span className="ad-bar-value"><strong>{number(item.count)}</strong></span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
