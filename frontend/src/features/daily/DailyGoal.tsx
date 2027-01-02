import { useState, type CSSProperties } from 'react';
import { Check, ChevronDown, Flame, Trophy } from 'lucide-react';
import { useDetailsMenu } from '../../hooks/useDetailsMenu';
import { dayText, wordFor } from '../../lib/format';
import { clock, GOAL_MINUTES, goalNow, shortTime, type BestDay, type TypingDay } from '../../lib/typingTime';
import { t } from '../../lib/i18n';

const TO_GO = [t('All done today'), t('One to go today'), t('Two to go today'), t('Three to go today')];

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
  const { menu, close } = useDetailsMenu();
  const [choosing, setChoosing] = useState(false);

  const today = week[week.length - 1];
  const { stage, share, left, test, finishes } = goalNow(today.seconds, minutes, best);
  const testName = test < 60 ? t('{0} second', test) : t('{0} minute', test / 60);
  const bestName = best && dayText(best.date, { weekday: 'short', day: 'numeric', month: 'short' });
  const bar = <span className="dg-bar" aria-hidden="true"><i style={{ '--share': share } as CSSProperties} /></span>;

  const steps = [
    { name: streak ? t('Keep your streak') : t('Start a streak'), icon: Flame, done: today.runs > 0, value: streak ? `${streak} ${wordFor(streak, 'day')}` : t('Play once'), note: '' },
    { name: t('Type {0} minutes', minutes), icon: Check, done: stage !== 'goal', value: stage !== 'goal' ? t('Done') : today.seconds ? t('{0} left', left) : '', note: '' },
    // Nothing to beat until there has been an earlier day.
    ...(best ? [{
      name: stage === 'best' ? t('New best day') : t('Beat your best day'), icon: Trophy, done: stage === 'best',
      value: stage === 'best' ? clock(today.seconds) : stage === 'record' ? t('{0} left', left) : clock(best.seconds),
      note: stage === 'best' ? t('Before today: {0}, on {1}', clock(best.seconds), bestName) : stage === 'record' ? t('{0} of {1}, set on {2}', clock(today.seconds), clock(best.seconds), bestName) : '',
    }] : []),
  ];
  const finished = steps.filter((step) => step.done).length;
  const now = steps.findIndex((step) => !step.done);
  const label = {
    goal: { name: t('Today’s goal'), value: today.seconds ? t('{0} left', left) : t('{0} to go', left), icon: null },
    record: { name: t('Beat your best day'), value: left, icon: <Trophy size={14} aria-hidden="true" /> },
    best: { name: t('New best day'), value: shortTime(today.seconds), icon: <Trophy size={14} aria-hidden="true" /> },
    done: { name: t('Today’s goal'), value: t('Done'), icon: <Check size={15} strokeWidth={3} aria-hidden="true" /> },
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
        <div className="dg-head"><h2>{TO_GO[steps.length - finished]}</h2><span>{t('{0} of {1}', finished, steps.length)}</span></div>
        <ol className="dg-steps">
          {steps.map((step, index) => (
            <li key={index} className={step.done ? 'dg-ok' : index === now ? 'dg-now' : ''} aria-current={index === now ? 'step' : undefined}>
              <i aria-hidden="true">{step.done ? <Check size={16} strokeWidth={3} /> : index !== now && <step.icon size={14} />}</i>
              <span>{step.name}{step.done && <span className="visually-hidden"> {t('(done)')}</span>}</span>
              <small>{step.value}</small>
              {index === now && today.seconds > 0 && bar}
              {step.note && <p>{step.note}</p>}
            </li>
          ))}
        </ol>
        <button type="button" className="primary-button dg-go" onClick={() => { close(); onStart(test); }}>
          {now < 0 ? t('Keep typing') : finishes ? stage === 'record' ? t('Beat it with a {0} test', testName) : t('Finish it with a {0} test', testName) : t('Start a {0} test', testName)}
        </button>
        <div className="dg-foot">
          {choosing && onGoalChange ? <>
            <span id="dg-choose">{t('Minutes a day')}</span>
            <div role="group" aria-labelledby="dg-choose">{GOAL_MINUTES.map((choice) => (
              <button type="button" key={choice} autoFocus={choice === minutes} aria-pressed={choice === minutes} aria-label={t('{0} minutes', choice)} onClick={() => { if (choice !== minutes) onGoalChange(choice); }}>{choice}</button>
            ))}</div>
          </> : <>
            <span>{t('Your goal: {0} min a day', minutes)}</span>
            {onGoalChange && <button type="button" aria-label={t('Change your daily goal')} onClick={() => setChoosing(true)}>{t('Change')}</button>}
          </>}
        </div>
      </div>
    </details>
  );
}
