import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Shorter lists are drawn whole. */
export const DRAW_ALL = 60;
/** Rows kept ready above and below the screen, so scrolling never shows a gap. */
const SPARE = 12;

/** Which rows of a long list are on or near the screen. `listTop` is where the list starts, measured from the top of the window. */
export function visibleRows(count: number, rowHeight: number, listTop: number, windowHeight: number) {
  if (count <= DRAW_ALL || rowHeight <= 0) return { from: 0, to: count };
  const shown = Math.ceil(windowHeight / rowHeight) + 2 * SPARE;
  const first = Math.floor(-listTop / rowHeight) - SPARE;
  const from = Math.max(0, Math.min(first, count - shown));
  return { from, to: Math.min(count, from + shown) };
}

/**
 * Draws only the rows of a long list that can be seen. Every row must be equally high; the height is measured from the
 * first one marked with `data-row`. `before` and `after` are the heights of the gaps that stand in for the rest.
 */
export function useVisibleRows<T extends HTMLElement>(count: number) {
  const list = useRef<T>(null);
  const [rowHeight, setRowHeight] = useState(54);
  const [range, setRange] = useState(() => visibleRows(count, 54, 0, window.innerHeight));
  const long = count > DRAW_ALL;

  useLayoutEffect(() => {
    if (!long) return;
    const measure = () => {
      const height = list.current?.querySelector<HTMLElement>('[data-row]')?.getBoundingClientRect().height;
      if (height) setRowHeight(height);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [long]);

  useEffect(() => {
    if (!long) return;
    let frame = 0;
    const look = () => {
      frame = 0;
      if (!list.current) return;
      const next = visibleRows(count, rowHeight, list.current.getBoundingClientRect().top, window.innerHeight);
      setRange((current) => (current.from === next.from && current.to === next.to ? current : next));
    };
    const soon = () => { frame ||= requestAnimationFrame(look); };
    look();
    // Caught on the way down, so it does not matter which part of the page scrolls.
    document.addEventListener('scroll', soon, { capture: true, passive: true });
    window.addEventListener('resize', soon);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('scroll', soon, { capture: true }); window.removeEventListener('resize', soon); };
  }, [long, count, rowHeight]);

  const from = long ? Math.min(range.from, count) : 0;
  const to = long ? Math.min(Math.max(range.to, from), count) : count;
  return { list, from, to, before: from * rowHeight, after: (count - to) * rowHeight };
}
