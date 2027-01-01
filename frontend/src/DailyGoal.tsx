import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronDown, Flame, Trophy } from 'lucide-react';
import { clock, GOAL_MINUTES, goalNow, shortTime, type BestDay, type TypingDay } from './typingTime';

const TO_GO = ['All done today', 'One to go today', 'Two to go today', 'Three to go today'];

/** The day in three steps: keep the streak, reach the goal, beat the best day. The top bar names the one that is next; a click shows them all. */
export default function DailyGoal({ week, minutes, best, streak, onGoalChange, onStart }: {
  week: TypingDay[];
  minutes: number;
  /** The most time typed on one day before today. */
  best?: BestDay | null;
  streak: number;
  /** Missing for guests, whose goal is fixed. */
  onGoalChange?: (minutes: number) => void;
  onStart: (seconds: 15 | 30 | 60 | 120) => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [choosing, setChoosing] = useState(false);
  const close = () => { if (menu.current) menu.current.open = false; };
  useEffect(() => {
    const outside = (event: Event) => {
      if (menu.current?.open && (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.current.contains(event.target as Node))) close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', outside);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', outside); };
  }, []);

  const today = week[week.length - 1];
  const { stage, share, left, test, finishes } = goalNow(today.seconds, minutes, best);
  const testName = test < 60 ? `${test} second` : `${test / 60} minute`;
  const bestName = best && new Date(`${best.date}T00:00:00.000Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const bar = <span className="dg-bar" aria-hidden="true"><i style={{ '--share': share } as CSSProperties} /></span>;

  const steps = [
    { name: streak ? 'Keep your streak' : 'Start a streak', icon: Flame, done: today.runs > 0, value: streak ? `${streak} ${streak === 1 ? 'day' : 'days'}` : 'Play once', note: '' },
    { name: `Type ${minutes} minutes`, icon: Check, done: stage !== 'goal', value: stage !== 'goal' ? 'Done' : today.seconds ? `${left} left` : '', note: '' },
    // Nothing to beat until there has been an earlier day.
    ...(best ? [{
      name: stage === 'best' ? 'New best day' : 'Beat your best day', icon: Trophy, done: stage === 'best',
      value: stage === 'best' ? clock(today.seconds) : stage === 'record' ? `${left} left` : clock(best.seconds),
      note: stage === 'best' ? `Before today: ${clock(best.seconds)}, on ${bestName}` : stage === 'record' ? `${clock(today.seconds)} of ${clock(best.seconds)}, set on ${bestName}` : '',
    }] : []),
  ];
  const finished = steps.filter((step) => step.done).length;
  const now = steps.findIndex((step) => !step.done);
  const label = {
    goal: { name: 'Today’s goal', value: `${left} ${today.seconds ? 'left' : 'to go'}`, icon: null },
    record: { name: 'Beat your best day', value: left, icon: <Trophy size={14} aria-hidden="true" /> },
    best: { name: 'New best day', value: shortTime(today.seconds), icon: <Trophy size={14} aria-hidden="true" /> },
    done: { name: 'Today’s goal', value: 'Done', icon: <Check size={15} strokeWidth={3} aria-hidden="true" /> },
  }[stage];

  return (
    <details className="dg" ref={menu} onToggle={(event) => { if (!event.currentTarget.open) setChoosing(false); }}>
      <summary>
        <span className="dg-name">{label.name}</span>
        <span className="dg-left">{label.icon}{label.value}</span>
        {bar}
        <ChevronDown className="dg-open" size={15} aria-hidden="true" />
      </summary>
      <div className="dg-pop">
        <div className="dg-head"><h2>{TO_GO[steps.length - finished]}</h2><span>{finished} of {steps.length}</span></div>
        <ol className="dg-steps">
          {steps.map((step, index) => (
            <li key={index} className={step.done ? 'dg-ok' : index === now ? 'dg-now' : ''} aria-current={index === now ? 'step' : undefined}>
              <i aria-hidden="true">{step.done ? <Check size={16} strokeWidth={3} /> : index !== now && <step.icon size={14} />}</i>
              <span>{step.name}{step.done && <span className="visually-hidden"> (done)</span>}</span>
              <small>{step.value}</small>
              {index === now && today.seconds > 0 && bar}
              {step.note && <p>{step.note}</p>}
            </li>
          ))}
        </ol>
        <button type="button" className="primary-button dg-go" onClick={() => { close(); onStart(test); }}>
          {now < 0 ? 'Keep typing' : finishes ? `${stage === 'record' ? 'Beat' : 'Finish'} it with a ${testName} test` : `Start a ${testName} test`}
        </button>
        <div className="dg-foot">
          {choosing && onGoalChange ? <>
            <span id="dg-choose">Minutes a day</span>
            <div role="group" aria-labelledby="dg-choose">{GOAL_MINUTES.map((choice) => (
              <button type="button" key={choice} autoFocus={choice === minutes} aria-pressed={choice === minutes} aria-label={`${choice} minutes`} onClick={() => { if (choice !== minutes) onGoalChange(choice); }}>{choice}</button>
            ))}</div>
          </> : <>
            <span>Your goal: {minutes} min a day</span>
            {onGoalChange && <button type="button" aria-label="Change your daily goal" onClick={() => setChoosing(true)}>Change</button>}
          </>}
        </div>
      </div>
    </details>
  );
}
