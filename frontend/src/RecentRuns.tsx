import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Gamepad2, GraduationCap, Keyboard, Quote, Timer, Type } from 'lucide-react';
import type { SavedSession } from './api';
import { getGuestRuns } from './guestRuns';
import { lessons } from './lessons';
import { ordinal } from './RaceRecord';

const kinds = {
  race: { icon: Gamepad2 },
  daily: { icon: CalendarDays },
  time: { icon: Timer },
  words: { icon: Type },
  quote: { icon: Quote },
  lesson: { icon: GraduationCap },
};

/** What was played, in a few words: the thing that makes two speeds comparable. */
function runName(session: SavedSession) {
  if (session.mode === 'daily') return 'Daily challenge';
  if (session.mode === 'race') return session.racePlace ? `Race · ${ordinal(session.racePlace)} place` : 'Race';
  if (session.mode === 'lesson' || session.lessonId.startsWith('lesson-')) return lessons.find((item) => item.id === session.lessonId)?.title ?? 'Lesson';
  if (session.mode === 'time') return `${session.timeLimitSeconds} second test`;
  if (session.mode === 'words') return `${session.wordCount} word test`;
  return `${session.quoteLength[0].toUpperCase()}${session.quoteLength.slice(1)} quote`;
}

function when(value: string) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const calm = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Turns true the first time the element is scrolled to, so the motion is seen rather than played off screen. */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setSeen(true); }, { threshold: 0.2 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

function CountUp({ value, run, decimals = 0 }: { value: number; run: boolean; decimals?: number }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (calm()) { setProgress(1); return; }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 800));
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [run]);
  return <>{(value * progress).toFixed(decimals)}</>;
}

const mean = (runs: SavedSession[]) => runs.reduce((sum, run) => sum + run.wpm, 0) / runs.length;

export default function RecentRuns({ sessions, signedIn }: { sessions: SavedSession[]; signedIn: boolean }) {
  // A guest's runs live in this browser, oldest first; the account's arrive newest first.
  const list: SavedSession[] = signedIn ? sessions : getGuestRuns().reverse().map((run) => ({ ...run, _id: run.playedAt, createdAt: run.playedAt }));
  const recent = list.slice(0, 20);
  const average = recent.length ? mean(recent) : 0;
  const top = Math.max(1, ...recent.map((run) => run.wpm));
  const oldestFirst = [...recent].reverse();
  const best = recent.find((run) => run.wpm === top);
  // The last five runs against the five before them.
  const trend = recent.length >= 10 ? mean(recent.slice(0, 5)) - mean(recent.slice(5, 10)) : null;
  const [ref, seen] = useSeen<HTMLElement>();

  return (
    <section ref={ref} className={`rr ${seen ? 'rr-seen' : ''}`} aria-labelledby="rr-title">
      <header className="rr-head">
        <h2 id="rr-title">Recent runs</h2>
        {signedIn
          ? <Link to="/stats" className="rr-all">View all <ArrowRight size={14} aria-hidden="true" /></Link>
          : <Link to="/signup" className="rr-all">Save your progress <ArrowRight size={14} aria-hidden="true" /></Link>}
      </header>

      {recent.length > 1 && (
        <figure className="rr-chart">
          <dl className="rr-stats">
            <div><dt>Average</dt><dd><CountUp value={average} run={seen} decimals={2} /><small>WPM</small></dd></div>
            <div><dt>Best</dt><dd><CountUp value={top} run={seen} /><small>WPM</small></dd></div>
            {trend !== null && (
              <div title="Average of your last 5 runs compared with the 5 before">
                <dt>Last 5 vs previous 5</dt>
                <dd className={trend >= 0.005 ? 'rr-up' : trend <= -0.005 ? 'rr-down' : ''}>
                  {trend >= 0.005 ? '▲ ' : trend <= -0.005 ? '▼ ' : ''}<CountUp value={Math.abs(trend)} run={seen} decimals={2} /><small>WPM</small>
                </dd>
              </div>
            )}
          </dl>
          <div className="rr-bars" aria-hidden="true">
            <span className="rr-average" style={{ bottom: `${(average / top) * 100}%` }} />
            {oldestFirst.map((run, index) => (
              <i
                key={run._id}
                className={`${run.wpm >= average ? 'rr-over' : ''} ${run === best ? 'rr-best' : ''} ${index < oldestFirst.length / 2 ? 'rr-start' : 'rr-end'}`}
                style={{ height: `${(run.wpm / top) * 100}%`, '--i': index } as CSSProperties}
              >
                <span className="rr-tip"><b>{Math.round(run.wpm)} WPM</b>{runName(run)} · {run.accuracy}% · {when(run.createdAt)}</span>
              </i>
            ))}
          </div>
          <figcaption>Last {recent.length} runs, oldest first. The dashed line is your average.</figcaption>
        </figure>
      )}

      {list.length > 0 ? (
        <ol className="rr-list">
          {list.slice(0, 3).map((session, row) => {
            const { icon: Icon } = kinds[session.mode] ?? kinds.lesson;
            const change = Math.round(session.wpm) - Math.round(average);
            return (
              <li key={session._id} style={{ '--i': row } as CSSProperties}>
                <span className="rr-speed"><b><CountUp value={session.wpm} run={seen} /></b><small>WPM</small></span>
                <span className="rr-what">
                  <strong><Icon size={14} aria-hidden="true" />{runName(session)}</strong>
                  {session.sentence && <small title={session.sentence}>{session.sentence}</small>}
                </span>
                {recent.length > 1 && (
                  <span className={`rr-change ${change > 0 ? 'rr-up' : change < 0 ? 'rr-down' : ''}`} title="Compared with your recent average">
                    {change > 0 ? `▲ ${change}` : change < 0 ? `▼ ${-change}` : 'average'}
                  </span>
                )}
                <span className="rr-meta">
                  <b>{session.accuracy}%</b>
                  <small>{when(session.createdAt)}</small>
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rr-empty"><Keyboard size={18} aria-hidden="true" />Finish your first test and your results will land here.</p>
      )}
    </section>
  );
}
