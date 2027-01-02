import type { CSSProperties } from 'react';
import { ArrowRight, CalendarDays, ClipboardCheck, FileText, Gamepad2, GraduationCap, Keyboard, Quote, Timer, Type } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { SavedSession } from '../../api';
import { CountUp, useSeen } from '../../components/motion';
import { ordinal } from '../../lib/format';
import { getGuestRuns } from '../../lib/guestRuns';
import { lessons } from '../lessons/lessons';

const kinds = {
  race: { icon: Gamepad2 },
  daily: { icon: CalendarDays },
  time: { icon: Timer },
  words: { icon: Type },
  quote: { icon: Quote },
  lesson: { icon: GraduationCap },
  exam: { icon: ClipboardCheck },
  own: { icon: FileText },
};

/** What was played, in a few words: the thing that makes two speeds comparable. */
function runName(session: SavedSession) {
  if (session.mode === 'daily') return 'Daily challenge';
  if (session.mode === 'own') return 'Own text';
  if (session.mode === 'exam') return session.passed ? 'Exam practice · passed' : 'Exam practice';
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
  // A guest's runs live in this browser, oldest first; the account's arrive newest first.
  const list: SavedSession[] = signedIn ? sessions : getGuestRuns().reverse().map((run) => ({ ...run, _id: run.playedAt, createdAt: run.playedAt }));
  const recent = list.slice(0, 10);
  const top = Math.max(1, ...recent.map((run) => run.wpm));
  const low = Math.min(top, ...recent.map((run) => run.wpm));
  // The slowest run keeps a quarter of the height: from zero, ten similar speeds all look the same.
  const height = (wpm: number) => (top === low ? 100 : 25 + ((wpm - low) / (top - low)) * 75);
  const oldestFirst = [...recent].reverse();
  const best = recent.find((run) => run.wpm === top);
  const [ref, seen] = useSeen<HTMLElement>();

  return (
    <section ref={ref} className={`runs ${seen ? 'rr-seen' : ''}`} aria-labelledby="rr-title">
      <header className="rr-head">
        <h2 id="rr-title">Recent runs</h2>
        {signedIn
          ? <Link to="/stats?tab=overview" className="rr-all">View all <ArrowRight size={14} aria-hidden="true" /></Link>
          : <Link to="/signup" className="rr-all">Save your progress <ArrowRight size={14} aria-hidden="true" /></Link>}
      </header>

      {recent.length > 1 && (
        <div className="rr-bars" role="img" aria-label={`Your last ${recent.length} runs in words per minute: ${oldestFirst.map((run) => Math.round(run.wpm)).join(', ')}`}>
          {oldestFirst.map((run, index) => (
            <span
              key={run._id}
              className={`${run === best ? 'rr-best' : ''} ${index < oldestFirst.length / 2 ? 'rr-start' : 'rr-end'}`}
              style={{ '--i': index } as CSSProperties}
            >
              {Math.round(run.wpm)}
              <span className="rr-room"><i style={{ height: `${height(run.wpm)}%` }} /></span>
              <span className="rr-tip"><b>{Math.round(run.wpm)} WPM</b>{runName(run)} · {run.accuracy}% · {when(run.createdAt)}</span>
            </span>
          ))}
        </div>
      )}

      {list.length > 0 ? (
        <ol className="rr-list">
          {list.slice(0, 3).map((session, row) => {
            const { icon: Icon } = kinds[session.mode] ?? kinds.lesson;
            return (
              <li key={session._id} style={{ '--i': row } as CSSProperties}>
                <b className="rr-speed"><CountUp value={session.wpm} run={seen} /><span className="visually-hidden"> WPM</span></b>
                <span className="rr-what"><Icon size={14} aria-hidden="true" /><span>{runName(session)}</span></span>
                <span className="rr-accuracy">{session.accuracy}%<span className="visually-hidden"> accuracy</span></span>
                <time dateTime={session.createdAt}>{when(session.createdAt)}</time>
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
