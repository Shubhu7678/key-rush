import { useEffect, useRef, useState } from 'react';

const calm = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Turns true the first time the element is scrolled to, so the motion is seen rather than played off screen. */
export function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setSeen(true); }, { threshold: 0.2 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

/** Counts up once, when `run` turns true. A later change of `value` shows at once. */
export function CountUp({ value, run }: { value: number; run: boolean }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (calm()) { setProgress(1); return; }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 800));
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [run]);
  return <>{(value * progress).toFixed(0)}</>;
}
