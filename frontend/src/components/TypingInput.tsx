import { forwardRef, type TextareaHTMLAttributes } from 'react';

/** The invisible box that takes the keys of every run. Nothing on the device may change or complete what is typed. */
const TypingInput = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>((props, ref) => (
  <textarea {...props} ref={ref} className="typing-input" autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} rows={1} />
));
export default TypingInput;
