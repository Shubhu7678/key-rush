import { useMemo } from 'react';
import { ArrowDownRight } from 'lucide-react';
import TypingInput from '../../components/TypingInput';
import type { Practice } from './usePractice';

/** The text to type, with the real text box lying invisibly over it. */
export default function TypingStage({ practice }: { practice: Practice }) {
  const { isTest, isComplete, isWaiting, lesson, text, input, textInput, typingWindow, isFocused, setIsFocused, focusText } = practice;

  // A timed passage is thousands of characters long, far more than fits on screen. Draw only up to a
  // little past the cursor (growing in steps), and keep the timer ticks from redrawing the text at all.
  const drawnLength = Math.ceil((input.length + 500) / 250) * 250;
  const characters = useMemo(() => Array.from(text.slice(0, drawnLength), (character, index) => {
    const typed = input[index];
    const className = typed === undefined
      ? index === input.length ? 'character character-current' : 'character'
      : typed === character ? 'character character-correct' : 'character character-wrong';
    return <span className={className} key={`${isTest ? 'sentence' : lesson.id}-${index}`}>{character}</span>;
  }), [text, drawnLength, input, isTest, lesson.id]);

  return (
    <div className={`typing-stage ${isFocused ? 'typing-stage-focused' : ''} ${isComplete ? 'typing-stage-complete' : ''}`} onClick={focusText}>
      <div className="typing-window" ref={typingWindow.box} aria-hidden="true">
        <div className="typing-copy" ref={typingWindow.copy} style={{ transform: `translateY(-${typingWindow.offset}px)` }}>
          {isTest && <i className="fx-caret" ref={typingWindow.caret} />}
          {characters}
        </div>
      </div>
      <TypingInput
        ref={textInput}
        value={input}
        onChange={practice.handleTyping}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onKeyDown={practice.handleTypingKey}
        aria-label="Type the displayed practice text here"
        disabled={isComplete || isWaiting}
      />
      <div className={`stage-prompt ${isTest || input || isFocused || isWaiting ? 'stage-prompt-hidden' : ''}`} aria-hidden={Boolean(input || isFocused || isWaiting)}>
        <span className="prompt-key">A</span><span>Start typing to begin</span><ArrowDownRight size={15} />
      </div>
    </div>
  );
}
