import type { CSSProperties } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import type { UserStats } from '../../api';
import { CountUp } from '../../components/motion';
import { getGuestRuns } from '../../lib/guestRuns';

interface HudProps {
  running: boolean;
  /** Seconds left in a timed test, or words done out of the total. */
  big: number;
  unit: string;
  wpm: number;
  accuracy: number;
  /** The record for this exact test; 0 when there is none. */
  best: number;
}

export function FocusHud({ running, big, unit, wpm, accuracy, best }: HudProps) {
  return (
    <div className="fx-hud">
      <p className="fx-count"><strong>{big}</strong><span>{unit}</span></p>
      {running ? (
        <dl className="fx-live">
          <div><dd>{Math.round(wpm)}</dd><dt>wpm</dt></div>
          <div><dd>{accuracy}%</dd><dt>accuracy</dt></div>
        </dl>
      ) : best > 0 && <p className="fx-best"><Trophy size={14} aria-hidden="true" /> Your best <b>{Math.round(best)}</b> WPM</p>}
    </div>
  );
}

export function FocusHint({ running, onNewText, onRestart }: { running: boolean; onNewText: () => void; onRestart: () => void }) {
  return (
    <div className="fx-hint">
      {!running && <span className="fx-hint-lead"><span className="fx-desktop">Start typing to begin</span><span className="fx-touch">Tap the text to start</span></span>}
      {!running && <button type="button" onClick={onNewText}><kbd>Tab</kbd> new text</button>}
      <button type="button" onClick={onRestart}><kbd>Esc</kbd><RotateCcw size={14} className="fx-touch" aria-hidden="true" /> restart</button>
    </div>
  );
}

/** Lifetime numbers under the test: from the account, or from this browser for a guest. */
export function FocusStats({ stats, signedIn, mode, target }: { stats: UserStats | null; signedIn: boolean; mode: string; target: number }) {
  const runs = signedIn ? [] : getGuestRuns();
  const tests = signedIn ? stats?.gamesPlayed ?? 0 : runs.length;
  if (!tests) return null;
  const mean = (pick: 'wpm' | 'accuracy') => runs.reduce((sum, run) => sum + run[pick], 0) / runs.length;
  // The average for just the test that is selected; lessons and other lengths stay out of it.
  const matching = runs.filter((run) => !run.lessonId.startsWith('lesson-') && run.mode === mode && (mode === 'time' ? run.timeLimitSeconds === target : run.wordCount === target));
  const here = signedIn
    ? stats?.modeRecords.find((record) => record.mode === mode && record.target === target)?.averageWpm
    : matching.length ? matching.reduce((sum, run) => sum + run.wpm, 0) / matching.length : undefined;
  const best = Math.round(signedIn ? stats?.bestWpm ?? 0 : Math.max(...runs.map((run) => run.wpm)));
  const overall = signedIn ? stats?.averageWpm ?? 0 : mean('wpm');
  const accuracy = Math.round(signedIn ? stats?.averageAccuracy ?? 0 : mean('accuracy'));
  // Quotes have no length, so the overall average takes the lead there.
  const lead = mode !== 'quote' ? here : overall;
  const label = mode === 'quote' ? 'Your average' : mode === 'time' ? `Your ${target}s average` : `Your ${target}-word average`;
  // Whole numbers throughout, so the average, the target and the gap always add up.
  const shown = lead === undefined ? undefined : Math.round(lead);
  // The next round five above the average: one step for each WPM on the way there.
  const goal = shown === undefined ? 0 : (Math.floor(shown / 5) + 1) * 5;
  const done = shown === undefined ? 0 : shown % 5;
  const rest = [
    ['Best', best],
    ['Accuracy', `${accuracy}%`],
    ['Tests', tests.toLocaleString()],
  ];
  return (
    <section className="fx-stats" aria-label="Your numbers">
      <div className="fx-row">
        <div className="fx-average">
          <p>{label}</p>
          <p className="fx-value">
            {/* Its full width is kept while it counts up, so nothing beside it moves. */}
            <strong style={{ minWidth: `calc(${String(shown ?? 0).length} * (1ch - .045em))` }}>{shown === undefined ? '–' : <CountUp value={shown} run />}</strong>WPM
          </p>
        </div>
        <div className="fx-goal">
          {shown === undefined ? <p>Finish one run to set it</p> : <p><span>Next target <b>{goal}</b></span><span>{goal - shown} to go</span></p>}
          <div className="fx-steps" aria-hidden="true">
            {Array.from({ length: 5 }, (_, step) => <i key={step} className={step < done ? 'fx-step-done' : ''} style={{ '--i': step } as CSSProperties} />)}
          </div>
        </div>
        <dl className="fx-rest">
          {rest.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
      </div>
    </section>
  );
}
