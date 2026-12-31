/** How big the text to type is, on every page with something to type. Kept in this browser; the sizes themselves are in modern.css. */
export const TEXT_SIZES = ['small', 'medium', 'large'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

const KEY = 'keyrush-text-size';

export function textSize(): TextSize {
  try {
    return TEXT_SIZES.find((size) => size === localStorage.getItem(KEY)) ?? 'medium';
  } catch {
    return 'medium';
  }
}

export function applyTextSize(size = textSize()) {
  document.documentElement.dataset.text = size;
}

export function setTextSize(size: TextSize) {
  try { localStorage.setItem(KEY, size); } catch { /* It still counts until the page is closed. */ }
  applyTextSize(size);
}
