import type { AdminOverview } from '../../api';
import OnlineList from './OnlineList';
import { MODE_NAMES, number, place } from './adminText';
import { timeAgo } from './visits';

function guestMode(run: NonNullable<AdminOverview['guests']>['recent'][number]) {
  if (run.mode === 'time') return `${run.timeLimitSeconds}s test`;
  if (run.mode === 'words') return `${run.wordCount}-word test`;
  if (run.mode === 'race') return 'Race';
  if (run.mode === 'lesson') return 'Lesson';
  return MODE_NAMES[run.mode] ?? run.mode;
}

export default function Guests({ guests, online }: { guests: AdminOverview['guests']; online: AdminOverview['online'] }) {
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
