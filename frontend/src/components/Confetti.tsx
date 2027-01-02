import { useState } from 'react';

const CONFETTI_COLORS = ['#f5c542', '#ffffff', '#5b8def', '#3fb950', '#f0713a'];

export default function Confetti({ pieces }: { pieces: number }) {
  // Positions are fixed when the result appears, so re-renders don't reshuffle the pieces mid-fall.
  const [items] = useState(() => Array.from({ length: pieces }, (_, index) => ({
    left: Math.random() * 100,
    delay: Math.random() * .5,
    duration: 1.6 + Math.random() * 1.4,
    drift: (Math.random() - .5) * 140,
    spin: (Math.random() - .5) * 900,
    color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  })));
  return (
    <span className="confetti" aria-hidden="true">
      {items.map((item, index) => (
        <i key={index} style={{ left: `${item.left}%`, background: item.color, animationDelay: `${item.delay}s`, animationDuration: `${item.duration}s`, ['--drift' as string]: `${item.drift}px`, ['--spin' as string]: `${item.spin}deg` }} />
      ))}
    </span>
  );
}
