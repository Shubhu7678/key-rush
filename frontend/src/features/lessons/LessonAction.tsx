import { fullLength } from '../../lib/format';
import type { Practice } from '../practice/usePractice';
import { KeyInstruction } from './KeyboardGuide';
import { t, tx } from '../../lib/i18n';

/** One row under the text, always the same height: Start, then the countdown, then the next key. */
export default function LessonAction({ practice, best }: { practice: Practice; best: number }) {
  const { settings, text, input, hasStarted, countdownSeconds } = practice;
  const { lessonMode, lessonWords, seconds } = settings;
  const length = lessonMode === 'time' ? fullLength(seconds) : lessonMode === 'words' ? t('{0} words', lessonWords) : t('The whole lesson');
  return (
    <div className="ln-act">
      {hasStarted ? <KeyInstruction character={text[input.length] ?? ''} /> : countdownSeconds !== null ? (
        <>
          <strong className="ln-count" role="timer" aria-live="polite">{countdownSeconds}</strong>
          <p>{t('Get ready, fingers on the home row.')}</p>
          <button type="button" className="ln-cancel" onClick={() => practice.reset({ focus: false, closePanel: false })}>{t('Cancel')}</button>
        </>
      ) : (
        <>
          <button type="button" className="ln-go" onClick={practice.startCountdown}>{tx('Start {0}', <kbd>{t('Enter')}</kbd>)}</button>
          <p>{tx('{0}, aim for {1}.{2}', length, <b>{t('90% accuracy')}</b>, best > 0 && <> {tx('Your best is {0}.', <b>{t('{0} wpm', Math.round(best))}</b>)}</>)}</p>
        </>
      )}
    </div>
  );
}
