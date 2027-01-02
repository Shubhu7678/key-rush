import { describe, expect, it } from 'vitest';
import { visibleRows } from './useVisibleRows';

describe('drawing only the rows on screen', () => {
  it('draws a short list whole', () => expect(visibleRows(60, 54, 0, 800)).toEqual({ from: 0, to: 60 }));
  it('follows the scrolling, with some rows to spare', () => {
    expect(visibleRows(1000, 50, 200, 800)).toEqual({ from: 0, to: 40 });
    expect(visibleRows(1000, 50, -25_000, 800)).toEqual({ from: 488, to: 528 });
  });
  it('stays inside the list, far above and far below it', () => {
    expect(visibleRows(1000, 50, 90_000, 800)).toEqual({ from: 0, to: 40 });
    expect(visibleRows(1000, 50, -900_000, 800)).toEqual({ from: 960, to: 1000 });
    expect(visibleRows(70, 50, -900_000, 4000)).toEqual({ from: 0, to: 70 });
  });
});
