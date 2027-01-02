import { useMemo } from 'react';
import { ArrowDownRight } from 'lucide-react';
import TypingInput from '../../components/TypingInput';
import { drawnLetters, hasHindi } from '../../lib/hindi';
import type { Practice } from './usePractice';
import { t } from '../../lib/i18n';

/** Hindi goes letter by letter as it is read, though most letters take several keys. `data-part` tells the caret how far in it is. */
function hindiLetters(text: string, input: string) {
  let from = 0;
  return drawnLetters(text).map((letter) => {
    const start = from;
    from += letter.length;
    const typed = input.slice(start, from);
    const isNext = input.length >= start && input.length < from;
    const state = !letter.startsWith(typed) ? 'character-wrong' : typed.length === letter.length ? 'character-correct' : '';
    return <span className={`character ${state} ${isNext ? 'character-current' : ''}`} data-part={isNext ? typed.length / letter.length : undefined} key={start}>{letter}</span>;
  });
}

/** The text to type, with the real text box lying invisibly over it. */
export default function TypingStage({ practice }: { practice: Practice }) {
  const { isTest, isComplete, isWaiting, lesson, text, input, textInput, typingWindow, isFocused, setIsFocused, focusText } = practice;

  // A timed passage is thousands of characters long, far more than fits on screen. Draw only up to a
  // little past the cursor (growing in steps), and keep the timer ticks from redrawing the text at all.
  const drawnLength = Math.ceil((input.length + 500) / 250) * 250;
  const hindi = hasHindi(text);
  const characters = useMemo(() => hindi ? hindiLetters(text.slice(0, drawnLength), input) : Array.from(text.slice(0, drawnLength), (character, index) => {
    const typed = input[index];
    const className = typed === undefined
      ? index === input.length ? 'character character-current' : 'character'
      : typed === character ? 'character character-correct' : 'character character-wrong';
    return <span className={className} key={`${isTest ? 'sentence' : lesson.id}-${index}`}>{character}</span>;
  }), [text, hindi, drawnLength, input, isTest, lesson.id]);

  return (
    <div className={`typing-stage ${isFocused ? 'typing-stage-focused' : ''} ${isComplete ? 'typing-stage-complete' : ''}`} onClick={focusText}>
      <div className="typing-window" ref={typingWindow.box} aria-hidden="true">
        <div className={`typing-copy ${hindi ? 'hindi-text' : ''}`} lang={hindi ? 'hi' : undefined} ref={typingWindow.copy} style={{ transform: `translateY(-${typingWindow.offset}px)` }}>
          {isTest && <i className="fx-caret" ref={typingWindow.caret} />}
          {characters}
        </div>
      </div>
      <TypingInput
        ref={textInput}
        lang={hindi ? 'hi' : undefined}
        value={input}
        onChange={practice.handleTyping}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onKeyDown={practice.handleTypingKey}
        aria-label={t('Type the displayed practice text here')}
        disabled={isComplete || isWaiting}
      />
      <div className={`stage-prompt ${isTest || input || isFocused || isWaiting ? 'stage-prompt-hidden' : ''}`} aria-hidden={Boolean(input || isFocused || isWaiting)}>
        <span className="prompt-key">A</span><span>{t('Start typing to begin')}</span><ArrowDownRight size={15} />
      </div>
    </div>
  );
}
