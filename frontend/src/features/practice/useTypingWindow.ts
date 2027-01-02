import { useEffect, useLayoutEffect, useRef, useState } from 'react';

function getLineOffset(box: HTMLDivElement | null, copy: HTMLDivElement | null) {
  const current = copy?.querySelector('.character-current') ?? copy?.lastElementChild;
  if (!box || !copy || !current) return 0;

  const lineHeight = Number.parseFloat(getComputedStyle(copy).lineHeight);
  if (!Number.isFinite(lineHeight) || lineHeight <= 0) return 0;

  const currentLine = Math.round((current.getBoundingClientRect().top - copy.getBoundingClientRect().top) / lineHeight);
  // Scroll before the reader runs out of text: the cursor stays on the second line (the first in a
  // two-line box), so there is always a line ahead that they have already seen.
  const linesShown = Math.round(box.clientHeight / lineHeight);
  return Math.max(0, currentLine - (linesShown >= 3 ? 1 : 0)) * lineHeight;
}

/** Keeps the line being typed in view, and the caret on the letter that is next. */
export function useTypingWindow() {
  const box = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const caret = useRef<HTMLElement>(null);
  const [offset, setOffset] = useState(0);

  const placeCaret = () => {
    const current = copy.current?.querySelector<HTMLElement>('.character-current');
    if (!current) return;
    if (caret.current) {
      caret.current.style.transform = `translate(${current.offsetLeft + current.offsetWidth * Number(current.dataset.part ?? 0)}px, ${current.offsetTop}px)`;
      caret.current.style.height = `${current.offsetHeight}px`;
    }
    // Which line of the box is being typed, so the lines after it can be dimmer. The text scrolls to
    // keep the cursor on the second line, so past the first line this stays 1.
    const line = Math.round(current.offsetTop / Number.parseFloat(getComputedStyle(copy.current!).lineHeight));
    box.current?.style.setProperty('--typing-line', String(Math.min(line, 1)));
  };

  useLayoutEffect(() => {
    setOffset(getLineOffset(box.current, copy.current));
    placeCaret();
  });

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setOffset(getLineOffset(element, copy.current));
      placeCaret();
    });
    document.fonts?.ready.then(placeCaret);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { box, copy, caret, offset };
}
