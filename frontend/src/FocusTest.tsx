import { Play, RotateCcw, Trophy } from 'lucide-react';
import type { UserStats } from './api';
import { getGuestRuns } from './guestRuns';
import type { Sample } from './recording';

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
export function FocusStats({ stats, signedIn, mode, target, onStart }: { stats: UserStats | null; signedIn: boolean; mode: string; target: number; onStart: () => void }) {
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
  const byLength = mode !== 'quote';
  const lead = byLength ? here : overall;
  const label = !byLength ? 'Overall average' : mode === 'time' ? `${target}s average` : `${target}-word average`;
  // Rounded first, so the difference always agrees with the two numbers on screen.
  const gap = byLength && lead !== undefined ? Number(lead.toFixed(2)) - Number(overall.toFixed(2)) : 0;
  const shown = lead === undefined ? undefined : Number(lead.toFixed(2));
  const [whole, decimals] = shown === undefined ? ['–', ''] : shown.toFixed(2).split('.');
  // The next round five above the average, and how far into the last five you are.
  const goal = shown === undefined ? 0 : (Math.floor(shown / 5) + 1) * 5;
  const filled = shown === undefined ? 0 : ((shown - (goal - 5)) / 5) * 100;
  const rest = [
    ['best', best],
    ...(byLength ? [['overall', overall.toFixed(2)]] : []),
    ['accuracy', `${accuracy}%`],
    ['tests', tests.toLocaleString()],
  ];
  return (
    <section className="fx-stats" aria-label="Your numbers">
      <div className="fx-average">
        <p>{label}</p>
        <p className="fx-value">{whole}{decimals && <small>.{decimals}</small>}<em>wpm</em></p>
      </div>
      <div className="fx-goal">
        {shown === undefined ? <p>Finish one run to set your average.</p> : <>
          <p><span>Next target <b>{goal}</b></span><span>{(goal - shown).toFixed(2)} to go</span></p>
          <div className="fx-meter" aria-hidden="true"><i style={{ width: `${filled}%` }} /></div>
          <p>Beat {shown.toFixed(2)} to raise your average</p>
        </>}
      </div>
      <button type="button" onClick={onStart}><Play size={13} aria-hidden="true" /> {shown === undefined ? 'Start' : 'Play again'}</button>
      <dl className="fx-rest">
        {Math.abs(gap) >= 0.005 && <div><dt>vs overall</dt><dd>{gap > 0 ? '+' : '−'}{Math.abs(gap).toFixed(2)}</dd></div>}
        {rest.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
    </section>
  );
}

/** Speed over the course of one run, from the keystroke recording. */
export function RunGraph({ samples, seconds }: { samples: Sample[]; seconds: number }) {
  const speeds: number[] = [];
  // The first two seconds swing too wildly to be worth drawing.
  for (let second = 2; second <= seconds; second += 1) {
    let chars = 0;
    for (const [ms, typed] of samples) { if (ms > second * 1000) break; chars = typed; }
    speeds.push((chars / 5) * (60 / second));
  }
  if (speeds.length < 3) return null;
  const peak = Math.max(...speeds);
  const top = Math.ceil(peak / 20) * 20 || 20;
  const x = (index: number) => (index / (speeds.length - 1)) * 600;
  const y = (wpm: number) => 116 - (wpm / top) * 108;
  const line = speeds.map((wpm, index) => `${x(index)},${y(wpm)}`).join(' ');
  return (
    <figure className="fx-graph">
      <figcaption><span>Speed during the run</span><span>peak {Math.round(peak)} WPM</span></figcaption>
      <svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label={`Speed over the run, peaking at ${Math.round(peak)} words per minute`}>
        <polygon points={`0,120 ${line} 600,120`} />
        <polyline points={line} pathLength={1} />
      </svg>
    </figure>
  );
}
