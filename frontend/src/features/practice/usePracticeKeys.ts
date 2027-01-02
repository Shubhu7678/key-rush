import { useEffect, type KeyboardEvent, type RefObject } from 'react';

interface PracticeKeysOptions {
  isTest: boolean;
  isLearning: boolean;
  hasStarted: boolean;
  isCountingDown: boolean;
  isComplete: boolean;
  sharing: boolean;
  textInput: RefObject<HTMLTextAreaElement>;
  focusText: () => void;
  onStart: () => void;
  onNewTest: () => void;
  onRestart: () => void;
  onTryAgain: () => void;
  onNext: () => void;
}

/** Everything the keyboard does around a run. Returns what Tab and Escape do inside the typing area. */
export function usePracticeKeys({ isTest, isLearning, hasStarted, isCountingDown, isComplete, sharing, textInput, focusText, onStart, onNewTest, onRestart, onTryAgain, onNext }: PracticeKeysOptions) {
  // With a mouse and keyboard, the test is ready to type the moment the page is.
  useEffect(() => {
    if (isTest && !isComplete && window.matchMedia?.('(pointer: fine)').matches) focusText();
  }, [isTest, isComplete]);

  // After a click on a setting, typing a letter still goes into the test.
  useEffect(() => {
    if (!isTest || isComplete || sharing) return;
    function typeAnywhere(event: globalThis.KeyboardEvent) {
      if (event.key.length !== 1 || event.key === ' ' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target === document.body || target.closest('.speed-bar button') || (target.closest('.speed-bar input') && !/\d/.test(event.key))) focusText();
    }
    window.addEventListener('keydown', typeAnywhere);
    return () => window.removeEventListener('keydown', typeAnywhere);
  }, [isTest, isComplete, sharing]);

  useEffect(() => {
    if (!isLearning || hasStarted || isCountingDown) return;
    function startOnEnter(event: globalThis.KeyboardEvent) {
      // Only when nothing else is focused, so Enter still works on buttons and fields.
      if (event.key === 'Enter' && event.target === document.body) onStart();
    }
    window.addEventListener('keydown', startOnEnter);
    return () => window.removeEventListener('keydown', startOnEnter);
  });

  // On the results the keys go on working, so nobody has to reach for the mouse between two tests.
  useEffect(() => {
    if (!(isTest || isLearning) || !isComplete || sharing) return;
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.repeat || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey || (event.key !== 'Tab' && event.key !== 'Escape')) return;
      const target = event.target as HTMLElement;
      // Someone moving through the buttons with Tab, typing in the key practice, or closing a menu, means just that.
      if (event.key === 'Tab' ? target !== document.body && target !== textInput.current : target.matches('input, textarea:enabled')) return;
      if (document.querySelector('[role="dialog"], details[open]')) return;
      event.preventDefault();
      if (event.key === 'Escape') onTryAgain();
      else onNext();
    }
    // Ahead of the menus' own Escape, which would already have closed them.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  return function handleTypingKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (isTest && event.key === 'Tab' && !event.shiftKey && !hasStarted) {
      event.preventDefault();
      onNewTest();
      return;
    }
    // Escape restarts a run; before one starts it leaves the text, so keyboard users can move on.
    if (isTest && event.key === 'Escape' && hasStarted) {
      onRestart();
      return;
    }
    if (event.key === 'Escape') textInput.current?.blur();
  };
}
