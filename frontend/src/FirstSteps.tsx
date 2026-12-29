import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, X } from 'lucide-react';
import type { UserStats } from './api';
import { getGuestRuns } from './guestRuns';

const HIDDEN_KEY = 'keyrush-first-steps-hidden';

/** Which of the three first things this player has done. */
function progressOf(stats: UserStats | null, signedIn: boolean) {
  if (signedIn) {
    return { test: (stats?.modeRecords.length ?? 0) > 0, lesson: (stats?.lessonsCompleted ?? 0) > 0, race: (stats?.raceStats?.wins ?? 0) > 0 };
  }
  const runs = getGuestRuns();
  return {
    test: runs.some((run) => run.mode !== 'race' && !run.lessonId.startsWith('lesson-')),
    lesson: runs.some((run) => run.lessonId.startsWith('lesson-')),
    race: runs.some((run) => run.mode === 'race' && run.racePlace === 1),
  };
}

/** A short list for someone new. It goes away once all three are done, or when closed. */
export default function FirstSteps({ stats, signedIn }: { stats: UserStats | null; signedIn: boolean }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1');
  // Until a signed-in player's record has arrived, there is no telling what they have done.
  if (hidden || (signedIn && !stats)) return null;
  const done = progressOf(stats, signedIn);
  const steps = [
    { done: done.test, title: 'Finish a test', badge: 'First steps', to: '/' },
    { done: done.lesson, title: 'Finish a lesson', badge: 'Quick learner', to: '/learn' },
    { done: done.race, title: 'Win a race', badge: 'First victory', to: '/game-zone' },
  ];
  const count = steps.filter((step) => step.done).length;
  if (count === steps.length) return null;

  function close() {
    localStorage.setItem(HIDDEN_KEY, '1');
    setHidden(true);
  }

  return (
    <section className="fsteps" aria-labelledby="fsteps-title">
      <header>
        <h2 id="fsteps-title">Getting started <span>{count} of {steps.length}</span></h2>
        <button type="button" onClick={close} aria-label="Hide getting started"><X size={15} aria-hidden="true" /></button>
      </header>
      <ol>
        {steps.map((step) => (
          <li className={step.done ? 'fsteps-done' : ''} key={step.title}>
            <span className="fsteps-mark" aria-hidden="true">{step.done && <Check size={13} strokeWidth={3} />}</span>
            <span><strong>{step.title}</strong><small>{step.done ? `${step.badge} badge earned` : `Earns the ${step.badge} badge`}</small></span>
            {!step.done && step.to !== '/' && <Link to={step.to} aria-label={step.title}><ArrowRight size={15} aria-hidden="true" /></Link>}
          </li>
        ))}
      </ol>
    </section>
  );
}
