import { useState } from 'react';
import { Flame } from 'lucide-react';
import { GOAL_MINUTES, shortTime, timeNote, type TypingDay } from './typingTime';

const dayName = (date: string, weekday: 'short' | 'long') => new Date(`${date}T00:00:00.000Z`).toLocaleDateString(undefined, { weekday, timeZone: 'UTC' });

/** Today's typing time, the goal it counts towards, and the last seven days. */
export default function DailyTime({ week, goal, streak, onGoalChange }: { streak: number; week: TypingDay[]; goal: number; onGoalChange: (minutes: number) => Promise<boolean> }) {
  const [failed, setFailed] = useState(false);
  const today = week[week.length - 1];
  if (!today) return null;
  const best = Math.max(...week.map((day) => day.seconds));
  // A little air above the tallest bar or the goal line, whichever is higher.
  const top = Math.max(best, goal * 60) * 1.08;
  const bestDay = best > 0 ? week.findIndex((day) => day.seconds === best) : -1;
  const describe = (day: TypingDay) => `${dayName(day.date, 'long')}: ${day.partial ? 'played, time not saved' : day.seconds ? `${shortTime(day.seconds)} typed` : 'no typing'}`;

  return (
    <section className="pg-card tt" aria-labelledby="tt-title">
      <div className="pg-card-head"><h2 id="tt-title">Typing time</h2><span>{week.some((day) => day.partial) ? 'Last 7 days. Dashed: played before time was counted' : 'Last 7 days'}</span></div>
      <div className="tt-body">
        <div className="tt-today">
          <p className="tt-now"><strong>{shortTime(today.seconds)}</strong> today</p>
          {streak > 0 && <p className="tt-streak"><Flame size={16} aria-hidden="true" /><b>{streak}</b> day streak{!today.runs && ', play today to keep it'}</p>}
          <p className="tt-note">{timeNote(week, goal)}</p>
          <div className="tt-goal" role="group" aria-label="Daily goal in minutes">
            <span>Daily goal</span>
            <div>{GOAL_MINUTES.map((minutes) => (
              <button type="button" key={minutes} aria-pressed={goal === minutes} aria-label={`${minutes} minutes`}
                onClick={() => { if (minutes !== goal) void onGoalChange(minutes).then((saved) => setFailed(!saved)); }}>{minutes}</button>
            ))}<small>min</small></div>
          </div>
          {failed && <p className="tt-failed" role="alert">Your goal could not be saved. Please try again.</p>}
        </div>
        <div className="tt-chart">
          <div className="tt-plot">
            <span className="tt-line" style={{ bottom: `${goal * 60 / top * 100}%` }} aria-hidden="true"><small>{goal} min</small></span>
            <ol>
              {week.map((day, index) => (
                <li key={day.date} title={describe(day)} aria-label={describe(day)}>
                  <i className={day.partial ? 'tt-unknown' : day.seconds >= goal * 60 ? 'tt-met' : ''} style={{ height: day.partial ? undefined : `${day.seconds / top * 100}%` }}>
                    {!day.partial && day.seconds > 0 && <b>{index === bestDay && <em>Best</em>}{shortTime(day.seconds)}</b>}
                  </i>
                </li>
              ))}
            </ol>
          </div>
          <div className="tt-days" aria-hidden="true">{week.map((day, index) => <span key={day.date} className={index === 6 ? 'tt-is-today' : ''}>{index === 6 ? 'Today' : dayName(day.date, 'short')}</span>)}</div>
        </div>
      </div>
    </section>
  );
}
