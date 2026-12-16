import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Gamepad2, GraduationCap, Keyboard, Quote, Timer, Type } from 'lucide-react';
import type { SavedSession } from './api';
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

export default function RecentRuns({ sessions, signedIn }: { sessions: SavedSession[]; signedIn: boolean }) {
  const recent = sessions.slice(0, 20);
  const average = recent.length ? recent.reduce((sum, run) => sum + run.wpm, 0) / recent.length : 0;
  const top = Math.max(1, ...recent.map((run) => run.wpm));
  // The bar under the pointer; its details replace the summary line.
  const [picked, setPicked] = useState<SavedSession | null>(null);

  return (
    <section className="rr" aria-labelledby="rr-title">
      <header className="rr-head">
        <h2 id="rr-title">Recent runs</h2>
        {signedIn
          ? <Link to="/stats" className="rr-all">View all <ArrowRight size={14} aria-hidden="true" /></Link>
          : <Link to="/signup" className="rr-all">Save your progress <ArrowRight size={14} aria-hidden="true" /></Link>}
      </header>

      {recent.length > 1 && (
        <figure className="rr-chart">
          <div className="rr-bars" onMouseLeave={() => setPicked(null)} aria-hidden="true">
            <span className="rr-average" style={{ bottom: `${(average / top) * 100}%` }} />
            {[...recent].reverse().map((run, index) => (
              <i key={run._id} className={picked?._id === run._id ? 'rr-picked' : ''} style={{ height: `${(run.wpm / top) * 100}%`, '--i': index } as CSSProperties} onMouseEnter={() => setPicked(run)} />
            ))}
          </div>
          <figcaption>
            {picked
              ? <><b>{Math.round(picked.wpm)} WPM</b> · {runName(picked)} · {when(picked.createdAt)}</>
              : <>Last {recent.length} runs, oldest first. The dashed line is your average, <b>{average.toFixed(2)} WPM</b>.</>}
          </figcaption>
        </figure>
      )}

      {sessions.length > 0 ? (
        <ol className="rr-list">
          {sessions.slice(0, 3).map((session) => {
            const { icon: Icon } = kinds[session.mode] ?? kinds.lesson;
            const change = Math.round(session.wpm) - Math.round(average);
            return (
              <li key={session._id}>
                <span className="rr-speed"><b>{Math.round(session.wpm)}</b><small>WPM</small></span>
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
        <p className="rr-empty"><Keyboard size={18} aria-hidden="true" />{signedIn ? 'Finish your first test and your results will land here.' : 'Your first run is waiting. Sign in to keep your progress.'}</p>
      )}
    </section>
  );
}
