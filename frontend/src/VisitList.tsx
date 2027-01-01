import { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { groupVisits, timeAgo, type EventKind, type Log, type Visit } from './visits';

const FILTERS: Array<{ label: string; empty: string; show: (kind: EventKind) => boolean }> = [
  { label: 'All', empty: 'Nothing yet. Sign-ups, sign-ins, runs and challenges will appear here.', show: () => true },
  { label: 'Tests', empty: 'No tests lately.', show: (kind) => kind === 'test' },
  { label: 'Races', empty: 'No races lately.', show: (kind) => kind === 'race' },
  { label: 'Sign-ins', empty: 'No sign-ins lately.', show: (kind) => kind === 'login' || kind === 'signup' },
];
const MAX_BARS = 10;
/** Visits drawn at first, and how many "Show more" adds. */
const AT_ONCE = 30;
const clock = (value: string) => new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

const Face = ({ visit, me }: { visit: Visit; me: string }) => <span className={`av-face ${visit.person === me ? 'av-face-me' : ''}`} aria-hidden="true">{visit.who[0].toUpperCase()}</span>;

/** Admin activity: one row per visit, opening to every event in it. */
export default function VisitList({ logs, me }: { logs: Log[]; me: string }) {
  const [filter, setFilter] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [drawn, setDrawn] = useState(AT_ONCE);
  const visits = useMemo(() => groupVisits(logs, FILTERS[filter].show), [logs, filter]);
  const fastest = Math.max(1, ...visits.map((visit) => visit.best));
  return (
    <section className="pg-card av" aria-label="Latest activity">
      <div className="pg-card-head">
        <h2>Latest activity</h2>
        <div className="ad-tabs" role="group" aria-label="Show">
          {FILTERS.map(({ label }, index) => <button type="button" key={label} aria-pressed={filter === index} onClick={() => { setFilter(index); setDrawn(AT_ONCE); }}>{label}</button>)}
        </div>
      </div>
      {visits.length === 0 ? <p className="pg-muted">{FILTERS[filter].empty}</p> : (
        <ol className="av-list">
          {visits.slice(0, drawn).map((visit) => {
            const isOpen = open === visit.id;
            const more = visit.events.length > 1;
            const shown = visit.speeds.slice(-MAX_BARS);
            const bestBar = shown.lastIndexOf(visit.best);
            const row = (
              <>
                <Face visit={visit} me={me} />
                <span className="av-who"><b>{visit.who}</b><small>{visit.summary}</small></span>
                <span className="av-bars" aria-hidden="true">
                  {shown.length > 1 && shown.map((speed, index) => <span key={index} className={index === bestBar ? 'av-top' : ''}>{speed}<i style={{ height: `${Math.max(4, speed / fastest * 34)}px` }} /></span>)}
                </span>
                <span className="av-best">{visit.best > 0 && <><span><b>{visit.best}</b> wpm</span>{visit.speeds.length > 1 && <small>best</small>}</>}</span>
                <time dateTime={visit.events[0].at} title={new Date(visit.events[0].at).toLocaleString()}>{timeAgo(visit.events[0].at)}</time>
                {more ? <ChevronDown size={15} aria-hidden="true" /> : <i />}
              </>
            );
            return (
              <li key={visit.id}>
                {more ? <button type="button" className="av-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : visit.id)}>{row}</button> : <div className="av-row">{row}</div>}
                {isOpen && (
                  <ol className="av-events">
                    {visit.events.map((event) => <li key={event.id}><span>{event.what}</span><span>{event.wpm ? <><b>{event.wpm}</b> wpm</> : ''}</span><time dateTime={event.at}>{clock(event.at)}</time></li>)}
                  </ol>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {visits.length > drawn && <button type="button" className="secondary-button compact-button av-more" onClick={() => setDrawn(drawn + AT_ONCE)}>Show {Math.min(AT_ONCE, visits.length - drawn)} more</button>}
      <p className="av-foot">The last 200 events are kept.</p>
    </section>
  );
}

/** The newest few visits, for the overview. */
export function RecentVisits({ logs, me }: { logs: Log[]; me: string }) {
  const visits = useMemo(() => groupVisits(logs).slice(0, 5), [logs]);
  return (
    <section className="pg-card" aria-label="Latest visits">
      <div className="pg-card-head"><h2>Latest visits</h2><Link to={{ hash: 'activity' }} replace className="ad-link">View all <ArrowRight size={14} aria-hidden="true" /></Link></div>
      {visits.length === 0 ? <p className="pg-muted">Nothing yet. Sign-ups, sign-ins, runs and challenges will appear here.</p> : (
        <ol className="av-recent">
          {visits.map((visit) => (
            <li key={visit.id}>
              <Face visit={visit} me={me} />
              <span className="av-who"><b>{visit.who}</b><small>{visit.summary}</small></span>
              <span className="av-when">{visit.best > 0 && <span><b>{visit.best}</b> wpm</span>}<time dateTime={visit.events[0].at}>{timeAgo(visit.events[0].at)}</time></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
