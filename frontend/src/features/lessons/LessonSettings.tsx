import { BookOpen, ChevronDown, Clock3, Shuffle, Type } from 'lucide-react';
import { useDetailsMenu } from '../../hooks/useDetailsMenu';
import { shortLength } from '../../lib/format';
import type { PracticeSettings } from '../practice/settings';

const MODES = {
  time: { label: 'Timed', icon: Clock3 },
  lesson: { label: 'Full lesson', icon: BookOpen },
  words: { label: 'Words', icon: Type },
};

interface LessonSettingsProps {
  settings: PracticeSettings;
  onChange: (changes: Partial<PracticeSettings>) => void;
  onNewText: () => void;
}

/** The menu that sets how a lesson is practised. */
export default function LessonSettings({ settings, onChange, onNewText }: LessonSettingsProps) {
  const { menu } = useDetailsMenu();
  const { lessonMode, lessonWords, seconds } = settings;
  const Icon = MODES[lessonMode].icon;
  const now = lessonMode === 'lesson' ? 'Full lesson' : lessonMode === 'words' ? `${lessonWords} words` : seconds < 60 ? `${seconds} seconds` : shortLength(seconds);
  return (
    <details className="ln-settings" ref={menu} onClick={(event) => {
      // A length or new text finishes the choice; switching mode keeps the menu open.
      if ((event.target as HTMLElement).closest('.beginner-run-options button, .ln-new-text')) event.currentTarget.open = false;
    }}>
      <summary><Icon size={14} aria-hidden="true" />{now}<ChevronDown size={14} aria-hidden="true" /></summary>
      <section className="beginner-run-controls" aria-label="Beginner practice mode">
        <div className="beginner-run-modes" role="group" aria-label="Practice mode">
          {(['time', 'lesson', 'words'] as const).map((mode) => {
            const { label, icon: ModeIcon } = MODES[mode];
            return (
              <button key={mode} className={lessonMode === mode ? 'beginner-run-mode beginner-run-mode-active' : 'beginner-run-mode'} aria-pressed={lessonMode === mode} onClick={() => onChange({ lessonMode: mode })}>
                <ModeIcon size={14} />{label}
              </button>
            );
          })}
        </div>
        {lessonMode === 'time' && (
          <div className="beginner-run-options" role="group" aria-label="Time limit">
            <span className="setting-label">Duration</span>
            {([10, 30, 60, 120] as const).map((choice) => <button key={choice} className={seconds === choice ? 'segment-active' : ''} aria-pressed={seconds === choice} onClick={() => onChange({ seconds: choice })}>{shortLength(choice)}</button>)}
          </div>
        )}
        {lessonMode === 'words' && (
          <div className="beginner-run-options" role="group" aria-label="Word target">
            <span className="setting-label">Word count</span>
            {([10, 50, 100] as const).map((choice) => <button key={choice} className={lessonWords === choice ? 'segment-active' : ''} aria-pressed={lessonWords === choice} onClick={() => onChange({ lessonWords: choice })}>{choice}</button>)}
          </div>
        )}
        {lessonMode === 'lesson' && <p className="ln-settings-hint">Type the whole lesson once, at your own pace.</p>}
        <button type="button" className="ln-new-text" onClick={onNewText}><Shuffle size={14} /> New text</button>
      </section>
    </details>
  );
}
