import type { ReactNode } from 'react';

// Solid gold icons, one per badge. They share one gradient, which <AchievementGold /> puts on the page.
const GOLD = 'url(#ach-gold)';
const line = { fill: 'none', stroke: GOLD, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ICONS: Record<string, ReactNode> = {
  star: <path d="M12 1.800a1 1 0 0 1 .9.6l2.600 5.6 6.100.8a1 1 0 0 1 .5 1.700l-4.500 4.2 1.200 6a1 1 0 0 1-1.500 1.1L12 18.800l-5.300 3a1 1 0 0 1-1.500-1.100l1.2-6-4.500-4.2a1 1 0 0 1 .5-1.700l6.100-.8 2.6-5.6a1 1 0 0 1 .9-.6Z" />,
  'first-run': <path d="M13.6 1.8 4.4 13.4c-.4.5 0 1.200.6 1.200h5.200l-1.400 7.100c-.2.800.8 1.300 1.300.600l9.500-11.900c.4-.5 0-1.200-.6-1.200h-5.400l1.300-6.800c.1-.8-.8-1.300-1.300-.6Z" />,
  'wpm-30': <><path {...line} strokeWidth="2.400" d="M12 6a7.800 7.800 0 1 0 0 15.600 7.800 7.800 0 0 0 0-15.600ZM12 10v4h3M9.800 2.400h4.400M12 2.400V6M18.200 6.600l1.400-1.400" /></>,
  'wpm-50': <><path {...line} strokeWidth="2.300" d="M14.500 7a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM14.500 11v3.200M12.600 3.200h3.800M14.500 3.200V7" /><path {...line} strokeWidth="2" d="M1.600 10.500h4.200M1 14h3.400M2.600 17.500h3" /></>,
  'wpm-70': <path fillRule="evenodd" d="M21.800 2.200c-5.600-.3-10 1.900-12.900 6.100l-4.300.5-2.800 4.300 4.6.3 5.200 5.200.3 4.600 4.300-2.800.5-4.300c4.200-2.9 6.400-7.300 6.100-12.900a1 1 0 0 0-1-1ZM15.600 6.2a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400ZM5.300 15.800c-2 .4-3.1 2.4-3.300 6.2 3.800-.2 5.800-1.300 6.200-3.300Z" />,
  'wpm-100': <><path d="M6.500 2.5h11v6.700a5.500 5.5 0 0 1-11 0ZM10.6 13.8h2.8l.5 4h-3.8ZM7.8 18.3h8.4a1 1 0 0 1 1 1v2.200H6.8v-2.2a1 1 0 0 1 1-1Z" /><path {...line} strokeWidth="1.800" d="M6.500 4.500H3.200v1.700c0 2.400 1.600 4.1 4 4.400M17.5 4.500h3.3v1.700c0 2.400-1.600 4.100-4 4.400" /></>,
  'runs-50': <path fillRule="evenodd" d="M12 1.800a7.2 7.200 0 1 1 0 14.400 7.2 7.2 0 0 1 0-14.4ZM12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM6.8 15.4a9 9 0 0 0 4 1.8l-2.3 5.3-1.6-2.8-3.200.2ZM17.2 15.4l3.1 4.500-3.2-.2-1.6 2.800-2.300-5.300a9 9 0 0 0 4-1.8Z" />,
  'streak-3': <path fillRule="evenodd" d="M12.400 1.600c.5 3.700 2.3 5.6 4.2 7.6 1.800 1.900 3.4 3.8 3.400 6.7 0 3.900-3.3 6.6-8 6.600s-8-2.700-8-6.700c0-2.600 1.2-4.6 2.900-6.2.1 1.800.7 3 1.900 3.6-.2-4.6 1.2-8.800 3.6-11.600ZM12.200 12.800c-.4 1.9-2.900 2.9-2.9 5.200 0 1.6 1.2 2.6 2.8 2.6s2.800-1 2.800-2.700c0-2.1-1.8-3-2.700-5.1Z" />,
  'streak-7': <path fillRule="evenodd" d="M7 1.800a1.200 1.2 0 0 1 1.2 1.2v1h7.6V3a1.200 1.200 0 0 1 2.400 0v1h.8A2.5 2.5 0 0 1 21.500 6.500v13A2.5 2.500 0 0 1 19 22H5a2.5 2.500 0 0 1-2.500-2.500v-13A2.500 2.500 0 0 1 5 4h.800V3A1.200 1.200 0 0 1 7 1.800ZM4.900 9.400v9.800c0 .2.2.400.4.4h13.4c.2 0 .4-.2.4-.4V9.400ZM7 11.600h2.600v2.6H7ZM10.700 11.600h2.6v2.600h-2.600ZM14.400 11.600H17v2.600h-2.600ZM7 15.300h2.600v2.6H7ZM10.700 15.3h2.600v2.6h-2.600Z" />,
  'lessons-5': <><rect x="3" y="13" width="4.600" height="8.500" rx="1.200" /><rect x="9.7" y="8" width="4.600" height="13.500" rx="1.200" /><rect x="16.4" y="2.5" width="4.600" height="19" rx="1.200" /></>,
  'lessons-25': <><path d="M12 3.500 1 8.800l11 5.300 8.600-4.100v5.800a1.200 1.2 0 0 0 2.400 0V8.800Z" /><path d="M5.500 13v4.200c0 1.800 2.900 3.300 6.500 3.300s6.500-1.500 6.500-3.3V13L12 16.100Z" /></>,
  'race-first': <><path {...line} strokeWidth="2.200" d="M4.500 2.500v19" /><path fillRule="evenodd" d="M6 3.500h14.500l-2.700 5 2.700 5H6ZM9 5.800v2.7h3V5.800ZM12 8.500v2.7h3V8.500Z" /></>,
  'race-win': <path fillRule="evenodd" d="M12 1.800a7.2 7.200 0 1 1 0 14.400 7.2 7.200 0 0 1 0-14.400Zm0 3.200-1.2 2.500-2.700.4 2 1.9-.5 2.700 2.400-1.300 2.400 1.300-.5-2.700 2-1.900-2.700-.4ZM6.800 15.4a9 9 0 0 0 4 1.8l-2.3 5.3-1.6-2.8-3.200.2ZM17.2 15.4l3.1 4.500-3.2-.2-1.6 2.800-2.300-5.300a9 9 0 0 0 4-1.8Z" />,
};

export function AchievementGold() {
  return (
    <svg width="0" height="0" className="ach-defs" aria-hidden="true">
      {/* In user space, so that flat strokes are shaded too. */}
      <linearGradient id="ach-gold" gradientUnits="userSpaceOnUse" x1="8" y1="2" x2="16" y2="22">
        <stop offset="0" stopColor="#ffe58a" />
        <stop offset=".5" stopColor="#f7c23c" />
        <stop offset="1" stopColor="#c98a12" />
      </linearGradient>
    </svg>
  );
}

export function AchievementGlyph({ id, size = 36 }: { id: string; size?: number }) {
  return <svg className="ach-glyph" viewBox="0 0 24 24" width={size} height={size} fill={GOLD} aria-hidden="true">{ICONS[id]}</svg>;
}
