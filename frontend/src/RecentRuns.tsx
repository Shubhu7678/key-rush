import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Gamepad2, GraduationCap, Keyboard, Quote, Timer, Type } from 'lucide-react';
import type { SavedSession } from './api';
import { lessons } from './lessons';
import { ordinal } from './RaceRecord';

const kinds = {
  race: { icon: Gamepad2, label: 'Race' },
  daily: { icon: CalendarDays, label: 'Daily' },
  time: { icon: Timer, label: 'Timed test' },
  words: { icon: Type, label: 'Words' },
  quote: { icon: Quote, label: 'Quote' },
  lesson: { icon: GraduationCap, label: 'Lesson' },
};

function runTitle(session: SavedSession) {
  if (session.mode === 'daily') return 'Daily challenge';
  if (session.mode === 'race') return session.racePlace ? `${ordinal(session.racePlace)} place${session.raceSize ? ` of ${session.raceSize}` : ''}` : 'Race online';
  return session.sentence || lessons.find((item) => item.id === session.lessonId)?.title || session.lessonId;
}

function when(value: string) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Speed over the latest runs, oldest on the left. */
function Trend({ speeds }: { speeds: number[] }) {
  const low = Math.min(...speeds);
  const span = Math.max(...speeds) - low || 1;
  const points = speeds.map((wpm, index) => `${(index / (speeds.length - 1)) * 116 + 2},${30 - ((wpm - low) / span) * 26}`);
  const [endX, endY] = points[points.length - 1].split(',');
  return (
    <svg className="rr-trend" viewBox="0 0 120 34" width="120" height="34" aria-hidden="true">
      <polyline points={points.join(' ')} pathLength={1} />
      <circle cx={endX} cy={endY} r="2.6" />
    </svg>
  );
}

export default function RecentRuns({ sessions, signedIn }: { sessions: SavedSession[]; signedIn: boolean }) {
  const recent = sessions.slice(0, 20);
  const average = recent.length ? Math.round(recent.reduce((sum, run) => sum + run.wpm, 0) / recent.length) : 0;

  return (
    <section className="rr" aria-labelledby="rr-title">
      <header className="rr-head">
        <div>
          <h2 id="rr-title">Recent runs</h2>
          <p>{recent.length > 1 ? `${average} WPM average over your last ${recent.length}` : 'A little better, each time.'}</p>
        </div>
        {recent.length > 1 && <Trend speeds={recent.map((run) => run.wpm).reverse()} />}
        {signedIn
          ? <Link to="/stats" className="rr-all">View all <ArrowRight size={14} aria-hidden="true" /></Link>
          : <Link to="/signup" className="rr-all">Save your progress <ArrowRight size={14} aria-hidden="true" /></Link>}
      </header>
      {sessions.length > 0 ? (
        <ol className="rr-list">
          {sessions.slice(0, 3).map((session) => {
            const { icon: Icon, label } = kinds[session.mode] ?? kinds.lesson;
            return (
              <li key={session._id}>
                <span className="rr-icon"><Icon size={17} aria-hidden="true" /></span>
                <span className="rr-what">
                  <strong title={runTitle(session)}>{runTitle(session)}</strong>
                  <small>{label} · {when(session.createdAt)}</small>
                </span>
                <span className="rr-accuracy">
                  <b>{session.accuracy}%</b>
                  <small>{session.mistakes === 0 ? 'No mistakes' : `${session.mistakes} ${session.mistakes === 1 ? 'mistake' : 'mistakes'}`}</small>
                </span>
                <span className="rr-speed"><b>{Math.round(session.wpm)}</b><small>WPM</small></span>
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
