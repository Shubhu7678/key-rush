import { fullLength } from '../../lib/format';
import type { Practice } from '../practice/usePractice';
import { KeyInstruction } from './KeyboardGuide';

/** One row under the text, always the same height: Start, then the countdown, then the next key. */
export default function LessonAction({ practice, best }: { practice: Practice; best: number }) {
  const { settings, text, input, hasStarted, countdownSeconds } = practice;
  const { lessonMode, lessonWords, seconds } = settings;
  const length = lessonMode === 'time' ? fullLength(seconds) : lessonMode === 'words' ? `${lessonWords} words` : 'The whole lesson';
  return (
    <div className="ln-act">
      {hasStarted ? <KeyInstruction character={text[input.length] ?? ''} /> : countdownSeconds !== null ? (
        <>
          <strong className="ln-count" role="timer" aria-live="polite">{countdownSeconds}</strong>
          <p>Get ready, fingers on the home row.</p>
          <button type="button" className="ln-cancel" onClick={() => practice.reset({ focus: false, closePanel: false })}>Cancel</button>
        </>
      ) : (
        <>
          <button type="button" className="ln-go" onClick={practice.startCountdown}>Start <kbd>Enter</kbd></button>
          <p>{length}, aim for <b>90% accuracy</b>.{best > 0 && <> Your best is <b>{Math.round(best)} wpm</b>.</>}</p>
        </>
      )}
    </div>
  );
}
