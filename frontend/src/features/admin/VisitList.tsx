import { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { groupPeople, timeAgo, type ActivePerson, type EventKind, type Log } from './visits';
import { LOCALE, t, tx } from '../../lib/i18n';

const FILTERS: Array<{ label: string; empty: string; show: (kind: EventKind) => boolean }> = [
  { label: t('All'), empty: t('Nothing yet. Sign-ups, sign-ins, runs and challenges will appear here.'), show: () => true },
  { label: t('Tests'), empty: t('No tests lately.'), show: (kind) => kind === 'test' },
  { label: t('Races'), empty: t('No races lately.'), show: (kind) => kind === 'race' },
  { label: t('Sign-ins'), empty: t('No sign-ins lately.'), show: (kind) => kind === 'login' || kind === 'signup' },
];
/** How many of the latest speeds the line shows. */
const TREND_RUNS = 20;
/** People drawn at first, and how many "Show more" adds. */
const AT_ONCE = 30;
const clock = (value: string) => new Date(value).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });

const Face = ({ person, me }: { person: ActivePerson; me: string }) => <span className={`av-face ${person.person === me ? 'av-face-me' : ''}`} aria-hidden="true">{person.who[0].toUpperCase()}</span>;

/** The latest speeds as a line, each person on their own scale, with a dot on the newest. */
function Trend({ speeds }: { speeds: number[] }) {
  const shown = speeds.slice(-TREND_RUNS);
  if (shown.length < 2) return <span className="av-trend" />;
  const low = Math.min(...shown);
  const high = Math.max(...shown);
  const range = high - low || 1;
  const y = (wpm: number) => 90 - ((wpm - low) / range) * 80;
  const points = shown.map((wpm, index) => `${index / (shown.length - 1) * 100},${y(wpm)}`).join(' ');
  return (
    <span className="av-trend" role="img" aria-label={t('Last {0} speeds: {1} WPM', shown.length, shown.join(', '))} title={t('Last {0} runs, {1} to {2} WPM', shown.length, low, high)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points={points} /></svg>
      <i style={{ top: `${y(shown[shown.length - 1])}%` }} />
    </span>
  );
}

const Speed = ({ value, name }: { value: number; name: string }) => <span className={`av-speed av-${name.toLowerCase()}`}>{value > 0 && <><b>{value}</b><small>{name}</small></>}</span>;

/** Admin activity: one row per person, opening to what they did day by day. */
export default function VisitList({ logs, me }: { logs: Log[]; me: string }) {
  const [filter, setFilter] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [drawn, setDrawn] = useState(AT_ONCE);
  const people = useMemo(() => groupPeople(logs, FILTERS[filter].show), [logs, filter]);
  return (
    <section className="pg-card av" aria-label={t('Latest activity')}>
      <div className="pg-card-head">
        <h2>{t('Latest activity')}</h2>
        <div className="ad-tabs" role="group" aria-label={t('Show')}>
          {FILTERS.map(({ label }, index) => <button type="button" key={label} aria-pressed={filter === index} onClick={() => { setFilter(index); setDrawn(AT_ONCE); }}>{label}</button>)}
        </div>
      </div>
      {people.length === 0 ? <p className="pg-muted">{FILTERS[filter].empty}</p> : (
        <ol className="av-list">
          {people.slice(0, drawn).map((person) => {
            const isOpen = open === person.id;
            return (
              <li key={person.id}>
                <button type="button" className="av-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : person.id)}>
                  <Face person={person} me={me} />
                  <span className="av-who"><b>{person.who}</b><small>{person.summary}</small></span>
                  <Trend speeds={person.speeds} />
                  <Speed value={person.average} name={t('Average')} />
                  <Speed value={person.best} name={t('Best')} />
                  <time dateTime={person.at} title={new Date(person.at).toLocaleString()}>{timeAgo(person.at)}</time>
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
                {isOpen && (
                  <div className="av-days" tabIndex={0} role="region" aria-label={t('What {0} did', person.who)}>
                    {person.days.map((day) => (
                      <section key={day.date}>
                        <h3>{day.label}<span>{day.summary}{day.best > 0 && t(', best {0} wpm', day.best)}</span></h3>
                        <ol className="av-events">
                          {day.events.map((event) => <li key={event.id}><time dateTime={event.at}>{clock(event.at)}</time><span>{event.what}</span><span>{event.wpm ? <>{tx('{0} wpm', <b>{event.wpm}</b>)}</> : ''}</span></li>)}
                        </ol>
                      </section>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {people.length > drawn && <button type="button" className="secondary-button compact-button av-more" onClick={() => setDrawn(drawn + AT_ONCE)}>{t('Show {0} more', Math.min(AT_ONCE, people.length - drawn))}</button>}
      <p className="av-foot">{t('Counted from the last 200 events.')}</p>
    </section>
  );
}

/** Whoever was here last, for the overview. */
export function RecentPeople({ logs, me }: { logs: Log[]; me: string }) {
  const people = useMemo(() => groupPeople(logs).slice(0, 5), [logs]);
  return (
    <section className="pg-card" aria-label={t('Recently active')}>
      <div className="pg-card-head"><h2>{t('Recently active')}</h2><Link to={{ hash: 'activity' }} replace className="ad-link">{t('View all')} <ArrowRight size={14} aria-hidden="true" /></Link></div>
      {people.length === 0 ? <p className="pg-muted">{t('Nothing yet. Sign-ups, sign-ins, runs and challenges will appear here.')}</p> : (
        <ol className="av-recent">
          {people.map((person) => (
            <li key={person.id}>
              <Face person={person} me={me} />
              <span className="av-who"><b>{person.who}</b><small>{person.summary}</small></span>
              <span className="av-when">{person.best > 0 && <span>{tx('{0} wpm', <b>{person.best}</b>)}</span>}<time dateTime={person.at}>{timeAgo(person.at)}</time></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
