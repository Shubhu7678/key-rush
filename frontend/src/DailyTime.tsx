import { useState } from 'react';
import { Check, Flame, Trophy } from 'lucide-react';
import { clock, GOAL_MINUTES, shortTime, timeNote, type BestDay, type TypingDay } from './typingTime';

const dayName = (date: string, weekday: 'short' | 'long') => new Date(`${date}T00:00:00.000Z`).toLocaleDateString(undefined, { weekday, timeZone: 'UTC' });

/** Today's typing time against the goal, and the last seven days. Every column is one day's goal, filling up. */
export default function DailyTime({ week, goal, best, streak, onGoalChange }: { streak: number; best?: BestDay | null; week: TypingDay[]; goal: number; onGoalChange: (minutes: number) => Promise<boolean> }) {
  const [failed, setFailed] = useState(false);
  const today = week[week.length - 1];
  if (!today) return null;
  const target = goal * 60;
  const share = (seconds: number) => Math.min(1, seconds / target);
  const done = today.seconds >= target;
  // Left out when some days have no known time, because the sum would be too low.
  const total = week.some((day) => day.partial) || week.filter((day) => day.seconds > 0).length < 2 ? 0 : week.reduce((sum, day) => sum + day.seconds, 0);
  // The record includes today as soon as today is the longest day.
  const isRecord = today.seconds > (best?.seconds ?? 0);
  const record = isRecord ? today : best;
  const describe = (day: TypingDay) => `${dayName(day.date, 'long')}: ${day.partial ? 'played, time not saved' : day.seconds ? `${shortTime(day.seconds)} typed${day.seconds >= target ? ', goal reached' : ''}` : 'no typing'}`;

  return (
    <section className="pg-card tt" aria-labelledby="tt-title">
      <h2 id="tt-title">Typing time</h2>
      <div className="tt-body">
        <div className="tt-today">
          <p className="tt-now"><strong>{today.seconds > 0 && (done || today.seconds < 60) ? shortTime(today.seconds) : Math.floor(today.seconds / 60)}</strong> {done ? 'today' : `of ${goal} min today`}</p>
          <span className="tt-bar" aria-hidden="true"><i style={{ width: `${share(today.seconds) * 100}%` }} /></span>
          <p className="tt-note">{timeNote(week, goal, best)}</p>
          <div className="tt-rows">
            {streak > 0 && <p><span>Streak</span><span className="tt-streak"><Flame size={17} aria-hidden="true" /><b>{streak}</b> {streak === 1 ? 'day' : 'days'}{!today.runs && ', play today to keep it'}</span></p>}
            {record && <p><span>Best day</span><span className="tt-streak"><Trophy size={16} aria-hidden="true" /><b>{clock(record.seconds)}</b> {isRecord ? 'today' : new Date(`${record.date}T00:00:00.000Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</span></p>}
            <div className="tt-goal" role="group" aria-label="Daily goal in minutes">
              <span>Daily goal</span>
              <div>{GOAL_MINUTES.map((minutes) => (
                <button type="button" key={minutes} aria-pressed={goal === minutes} aria-label={`${minutes} minutes`}
                  onClick={() => { if (minutes !== goal) void onGoalChange(minutes).then((saved) => setFailed(!saved)); }}>{minutes}</button>
              ))}<small>min</small></div>
            </div>
          </div>
          {failed && <p className="tt-failed" role="alert">Your goal could not be saved. Please try again.</p>}
        </div>
        <div className="tt-chart">
          <p className="tt-head"><span>Last 7 days</span>{total > 0 && <span><b>{shortTime(total)}</b> in total</span>}</p>
          <ol>
            {week.map((day, index) => {
              const isToday = index === week.length - 1;
              return (
                <li key={day.date} className={isToday ? 'tt-is-today' : ''} title={describe(day)}>
                  <span className="visually-hidden">{describe(day)}</span>
                  <b aria-hidden="true">{day.partial ? 'Played' : day.seconds > 0 ? shortTime(day.seconds) : ''}</b>
                  <span className="tt-track" aria-hidden="true">
                    {day.partial ? <Check size={18} /> : day.seconds > 0 && <i className={isToday || day.seconds >= target ? 'tt-gold' : ''} style={{ height: `${share(day.seconds) * 100}%` }} />}
                  </span>
                  <small aria-hidden="true">{isToday ? 'Today' : dayName(day.date, 'short')}</small>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
