import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { getAdminUsers, type AdminUser } from './api';
import { countryFlag } from './countries';

const PAGE = 25;
const CSV_AT_ONCE = 200;
/** Enough for a long time; more would be a job for the database itself. */
const CSV_MOST = 10_000;
const SETTLE_MS = 300;
const number = (value: number) => value.toLocaleString();
const shortDate = (value: string) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function downloadCsv(users: AdminUser[]) {
  // A leading quote stops spreadsheet apps running a name such as "=HYPERLINK(...)" as a formula.
  const cell = (value: unknown) => `"${String(value ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
  const lines = [['Name', 'Email', 'Username', 'Country', 'Sign-in', 'Joined', 'Runs', 'Best WPM'],
    ...users.map((user) => [user.name, user.email, user.username, user.country, user.google ? 'Google' : 'Email', user.joinedAt, user.runs, user.bestWpm])];
  const url = URL.createObjectURL(new Blob([lines.map((line) => line.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'keyrush-users.csv';
  link.click();
  URL.revokeObjectURL(url);
}

/** Every user, a page at a time. The server does the searching, so it finds people on any page. `updated` changes when the dashboard is refreshed. */
export default function AdminUsers({ token, updated }: { token: string; updated: string }) {
  const [sort, setSort] = useState<'newest' | 'active'>('newest');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ total: number; users: AdminUser[] } | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Asks when the typing stops, not at every letter.
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current) return;
    const timer = window.setTimeout(() => { setSearch(draft.trim()); setPage(0); }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [draft]);

  useEffect(() => {
    let stopped = false;
    const stop = new AbortController();
    getAdminUsers(token, { sort, search, from: page * PAGE, count: PAGE }, stop.signal).then((answer) => {
      if (stopped) return;
      setError('');
      // The last page can disappear when accounts are deleted.
      if (!answer.users.length && page > 0) return setPage(Math.max(0, Math.ceil(answer.total / PAGE) - 1));
      setData(answer);
    }).catch((reason) => { if (!stopped) setError(reason instanceof Error ? reason.message : 'Could not load the users.'); });
    return () => { stopped = true; stop.abort(); };
  }, [token, sort, search, page, updated]);

  async function csv() {
    setSaving(true);
    setError('');
    try {
      const all: AdminUser[] = [];
      for (let total = 1; all.length < Math.min(total, CSV_MOST);) {
        const answer = await getAdminUsers(token, { sort, search, from: all.length, count: CSV_AT_ONCE });
        if (!answer.users.length) break;
        all.push(...answer.users);
        total = answer.total;
      }
      downloadCsv(all);
    } catch {
      setError('Could not make the file. Please try again.');
    }
    setSaving(false);
  }

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE));
  const pick = (next: typeof sort) => { setSort(next); setPage(0); };
  return (
    <section className="pg-card" aria-label="Users">
      <div className="pg-card-head">
        <div className="ad-tabs" role="group" aria-label="Which users first">
          <button type="button" aria-pressed={sort === 'newest'} onClick={() => pick('newest')}>Newest</button>
          <button type="button" aria-pressed={sort === 'active'} onClick={() => pick('active')}>Most active</button>
        </div>
        <div className="ad-tools">
          <label className="ad-search"><Search size={13} aria-hidden="true" /><input value={draft} onChange={(event) => { typed.current = true; setDraft(event.target.value); }} placeholder="Search everyone" aria-label="Search users" maxLength={60} /></label>
          <button type="button" className="secondary-button compact-button" disabled={saving || !data?.total} onClick={() => void csv()}><Download size={14} /> CSV</button>
        </div>
      </div>
      {error && <p className="arena-error" role="alert">{error}</p>}
      {!data ? !error && <p className="pb-none">Loading…</p> : <>
        <div className="ad-table-wrap">
          <table className="lb-table">
            <thead><tr><th>User</th><th>Country</th><th>Sign-in</th><th>Joined</th><th>Runs</th><th>Best</th><th>Time typed</th><th>Last run</th></tr></thead>
            <tbody>
              {data.users.map((item) => (
                <tr key={item.id}>
                  <td className="ad-user"><strong>{item.name}</strong><small>{item.email}</small></td>
                  <td>{item.country ? `${countryFlag(item.country)} ${item.country}` : '–'}</td>
                  <td>{item.google ? 'Google' : 'Email'}</td>
                  <td>{shortDate(item.joinedAt)}</td>
                  <td>{number(item.runs)}</td>
                  <td>{item.runs ? Math.round(item.bestWpm) : '–'}</td>
                  <td>{item.runs ? `${Math.round(item.seconds / 60)}m` : '–'}</td>
                  <td>{item.lastActive ? shortDate(item.lastActive) : '–'}</td>
                </tr>
              ))}
              {data.users.length === 0 && <tr><td colSpan={8}>No matching users.</td></tr>}
            </tbody>
          </table>
        </div>
        {data.total > PAGE && (
          <nav className="us-pager" aria-label="Pages of users">
            <span>{number(page * PAGE + 1)}–{number(Math.min(data.total, (page + 1) * PAGE))} of {number(data.total)}</span>
            <button type="button" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={17} aria-hidden="true" /></button>
            <button type="button" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={17} aria-hidden="true" /></button>
          </nav>
        )}
      </>}
    </section>
  );
}
