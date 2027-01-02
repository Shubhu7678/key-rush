import type { CSSProperties } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { UserStats } from '../../api';
import { CountUp } from '../../components/motion';
import { getGuestRuns } from '../../lib/guestRuns';
import type { Language } from '../../lib/hindi';
import { recordsIn } from '../practice/settings';
import { t, tx } from '../../lib/i18n';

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
          <div><dd>{Math.round(wpm)}</dd><dt>{t('wpm')}</dt></div>
          <div><dd>{accuracy}%</dd><dt>{t('accuracy')}</dt></div>
        </dl>
      ) : best > 0 && <p className="fx-best"><Trophy size={14} aria-hidden="true" /> {tx('Your best {0} WPM', <b>{Math.round(best)}</b>)}</p>}
    </div>
  );
}

export function FocusHint({ running, hindi, wrongKeyboard, onNewText, onRestart }: { running: boolean; hindi: boolean; /** English letters were typed in a Hindi test. */ wrongKeyboard: boolean; onNewText: () => void; onRestart: () => void }) {
  return (
    <div className="fx-hint">
      {!running && hindi && <span className="fx-hint-lead" role="status">{wrongKeyboard ? <b>{tx('Your keyboard is typing English. Switch to your Hindi keyboard, or {0}.', <Link to="/settings">{t('change the language')}</Link>)}</b> : t('Type with the Hindi keyboard of your device')}</span>}
      {!running && !hindi && <span className="fx-hint-lead"><span className="fx-desktop">{t('Start typing to begin')}</span><span className="fx-touch">{t('Tap the text to start')}</span></span>}
      {!running && <button type="button" onClick={onNewText}>{tx('{0} new text', <kbd>{t('Tab')}</kbd>)}</button>}
      <button type="button" onClick={onRestart}>{tx('{0}{1} restart', <kbd>{t('Esc')}</kbd>, <RotateCcw size={14} className="fx-touch" aria-hidden="true" />)}</button>
    </div>
  );
}

/** Lifetime numbers under the test: from the account, or from this browser for a guest. */
export function FocusStats({ stats, signedIn, mode, language, target }: { stats: UserStats | null; signedIn: boolean; mode: string; language: Language; target: number }) {
  const runs = signedIn ? [] : getGuestRuns();
  const tests = signedIn ? stats?.gamesPlayed ?? 0 : runs.length;
  if (!tests) return null;
  const mean = (pick: 'wpm' | 'accuracy') => runs.reduce((sum, run) => sum + run[pick], 0) / runs.length;
  // The average for just the test that is selected; lessons and other lengths stay out of it.
  const matching = runs.filter((run) => !run.lessonId.startsWith('lesson-') && run.mode === mode && (run.language ?? 'english') === language && (mode === 'time' ? run.timeLimitSeconds === target : run.wordCount === target));
  const here = signedIn
    ? recordsIn(stats, language).find((record) => record.mode === mode && record.target === target)?.averageWpm
    : matching.length ? matching.reduce((sum, run) => sum + run.wpm, 0) / matching.length : undefined;
  const best = Math.round(signedIn ? stats?.bestWpm ?? 0 : Math.max(...runs.map((run) => run.wpm)));
  const overall = signedIn ? stats?.averageWpm ?? 0 : mean('wpm');
  const accuracy = Math.round(signedIn ? stats?.averageAccuracy ?? 0 : mean('accuracy'));
  // Quotes have no length, so the overall average takes the lead there.
  const lead = mode !== 'quote' ? here : overall;
  const label = mode === 'quote' ? t('Your average') : mode === 'time' ? t('Your {0}s average', target) : t('Your {0}-word average', target);
  // Whole numbers throughout, so the average, the target and the gap always add up.
  const shown = lead === undefined ? undefined : Math.round(lead);
  // The next round five above the average: one step for each WPM on the way there.
  const goal = shown === undefined ? 0 : (Math.floor(shown / 5) + 1) * 5;
  const done = shown === undefined ? 0 : shown % 5;
  const rest = [
    [t('Best'), best],
    [t('Accuracy'), `${accuracy}%`],
    [t('Tests'), tests.toLocaleString()],
  ];
  return (
    <section className="fx-stats" aria-label={t('Your numbers')}>
      <div className="fx-row">
        <div className="fx-average">
          <p>{label}</p>
          <p className="fx-value">
            {/* Its full width is kept while it counts up, so nothing beside it moves. */}
            {tx('{0}WPM', <strong style={{ minWidth: `calc(${String(shown ?? 0).length} * (1ch - .045em))` }}>{shown === undefined ? '–' : <CountUp value={shown} run />}</strong>)}
          </p>
        </div>
        <div className="fx-goal">
          {shown === undefined ? <p>{t('Finish one run to set it')}</p> : <p><span>{tx('Next target {0}', <b>{goal}</b>)}</span><span>{t('{0} to go', goal - shown)}</span></p>}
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
