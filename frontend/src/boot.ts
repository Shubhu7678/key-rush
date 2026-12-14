// The splash in index.html covers the app while it starts. It stays just long enough to be seen as an
// animation rather than a flicker, then fades away.
const MIN_VISIBLE_MS = 700;

export function dismissBoot() {
  const splash = document.getElementById('boot');
  if (!splash) return;
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.setTimeout(() => {
    splash.classList.add('boot-out');
    window.setTimeout(() => splash.remove(), 300);
  }, reduced ? 0 : Math.max(0, MIN_VISIBLE_MS - performance.now()));
}
