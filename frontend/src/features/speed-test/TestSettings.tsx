import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { shortLength } from '../../lib/format';
import type { PracticeSettings } from '../practice/settings';
import { t } from '../../lib/i18n';

/** One word in the bar. `label` is what it takes the room of when it is bold. */
function Choice({ label, name, title, on, onPick, children }: { label: string; name?: string; title?: string; on: boolean; onPick: () => void; children?: ReactNode }) {
  return <button type="button" data-label={label} aria-pressed={on} aria-label={name} title={title} onClick={onPick}>{children ?? label}</button>;
}

interface TestSettingsProps {
  settings: PracticeSettings;
  onChange: (changes: Partial<PracticeSettings>) => void;
  sound: boolean;
  onSound: (on: boolean) => void;
}

/** The line of choices above the speed test. */
export default function TestSettings({ settings, onChange, sound, onSound }: TestSettingsProps) {
  const navigate = useNavigate();
  const { mode, seconds, wordPreset, customWords, quoteLength, punctuation, numbers, difficulty } = settings;
  return (
    <div className="speed-room">
      {/* A click here keeps the cursor in the test, so nothing around the text changes. */}
      <section className="speed-bar" aria-label={t('Test settings')} onMouseDown={(event) => { if (!(event.target instanceof HTMLInputElement)) event.preventDefault(); }}>
        <div role="group" aria-label={t('Test type')}>
          {(['time', 'words', 'quote'] as const).map((choice) => <Choice key={choice} label={t(choice)} on={mode === choice} onPick={() => onChange({ mode: choice })} />)}
          <button type="button" data-label={t('Own text')} className="speed-own" onClick={() => navigate('/own-text')}>{t('Own text')}</button>
        </div>
        {mode === 'time' && (
          <div role="group" aria-label={t('Time')}>
            {([15, 30, 60, 120] as const).map((choice) => <Choice key={choice} label={shortLength(choice)} name={t('{0} seconds', choice)} on={seconds === choice} onPick={() => onChange({ seconds: choice })} />)}
          </div>
        )}
        {mode === 'words' && (
          <div role="group" aria-label={t('Number of words')}>
            {['10', '25', '50', '100'].map((choice) => <Choice key={choice} label={choice} on={wordPreset === choice} onPick={() => onChange({ wordPreset: choice, customWords: choice })} />)}
            {/* Picking Custom turns the button into the box, so the bar stays on one line. */}
            {wordPreset === 'custom'
              ? <input type="number" min="1" max="500" aria-label={t('Your own number of words')} autoFocus value={customWords} onChange={(event) => onChange({ customWords: event.target.value })} />
              : <Choice label={t('custom')} on={false} onPick={() => onChange({ wordPreset: 'custom' })} />}
          </div>
        )}
        {mode === 'quote' && (
          <div role="group" aria-label={t('Quote length')}>
            {(['short', 'medium', 'long'] as const).map((choice) => <Choice key={choice} label={t(choice)} on={quoteLength === choice} onPick={() => onChange({ quoteLength: choice })} />)}
          </div>
        )}
        <div role="group" aria-label={t('Extras')} className="speed-extras">
          <Choice label={t('@ punctuation')} name={t('Punctuation')} title={t('Punctuation')} on={punctuation} onPick={() => onChange({ punctuation: !punctuation })}><span>@<span> {t('punctuation')}</span></span></Choice>
          <Choice label={t('# numbers')} name={t('Numbers')} title={t('Numbers')} on={numbers} onPick={() => onChange({ numbers: !numbers })}><span>#<span> {t('numbers')}</span></span></Choice>
          <Choice label={t('sound')} name={t('Typing sound')} title={sound ? t('Sound on') : t('Sound off')} on={sound} onPick={() => onSound(!sound)} />
        </div>
        <div role="group" aria-label={t('Level')}>
          {(['easy', 'medium', 'hard'] as const).map((choice) => <Choice key={choice} label={t(choice)} on={difficulty === choice} onPick={() => onChange({ difficulty: choice })} />)}
        </div>
      </section>
    </div>
  );
}
