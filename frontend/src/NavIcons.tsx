import type { ReactNode } from 'react';

/**
 * KeyRush's own navigation icons: line icons with one accent detail each (the stopwatch needle,
 * the podium's top block). The accent takes `--nav-accent`, so the stylesheet can turn it gold
 * on the page you are on and leave it quiet everywhere else.
 */
interface IconProps { size?: number; className?: string }

function NavIcon({ size = 20, className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      className={`nav-icon ${className ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const accent = { stroke: 'var(--nav-accent, currentColor)' };
const accentFill = { fill: 'var(--nav-accent, currentColor)', stroke: 'none' };

/** Calendar with today marked. */
export function DailyIcon(props: IconProps) {
  return <NavIcon {...props}><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /><rect x="13" y="13" width="4" height="4" rx="1" style={accentFill} /></NavIcon>;
}

/** Checkered race flag. */
export function RaceIcon(props: IconProps) {
  return <NavIcon {...props}><path d="M5 21V3.5" /><path d="M5 4.5h13l-2.6 4.3L18 13H5" /><path d="M8 4.5h3.3v4.3H8zM11.3 8.8h3.3V13h-3.3z" style={accentFill} /></NavIcon>;
}

/** Stopwatch; the needle is the accent. */
export function SpeedIcon(props: IconProps) {
  return <NavIcon {...props}><circle cx="12" cy="13.5" r="7.5" /><path d="M10 2.5h4M12 2.5v3.5M18.5 6.5 20 5" /><path d="m12 13.5 3.6-3.6" style={{ ...accent, strokeWidth: 2.2 }} /><circle cx="12" cy="13.5" r="1.6" style={accentFill} /></NavIcon>;
}

/** Answer sheet with a tick. */
export function ExamIcon(props: IconProps) {
  return <NavIcon {...props}><rect x="4.500" y="3" width="15" height="18" rx="2.500" /><path d="M8.500 8h7M8.500 11.500h4" /><path d="m11 16.200 1.700 1.700 3.300-3.600" style={{ ...accent, strokeWidth: 2.200 }} /></NavIcon>;
}

/** Podium with a star over first place. */
export function LeaderboardIcon(props: IconProps) {
  return <NavIcon {...props}><path d="M3 21h18" /><rect x="3.5" y="13" width="5.5" height="8" /><rect x="15" y="15.5" width="5.5" height="5.5" /><rect x="9.2" y="9" width="5.6" height="12" style={accent} /><path d="m12 2.8 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" style={accentFill} /></NavIcon>;
}

/** The F keycap; its home-row bump is the accent. */
export function LearnIcon(props: IconProps) {
  return <NavIcon {...props}><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M8.5 15.5v-7h6M8.5 12H13" /><path d="M10.5 17.8h3" style={{ ...accent, strokeWidth: 2.2 }} /></NavIcon>;
}

/** Rising line chart. */
export function ProgressIcon(props: IconProps) {
  return <NavIcon {...props}><path d="M4 4v16h16" /><path d="m7.5 15 3.5-4 3 2.5 5-6.5" style={accent} /><circle cx="19" cy="7" r="1.6" style={accentFill} /></NavIcon>;
}

/** Dashboard grid with one tile picked out. */
export function DashboardIcon(props: IconProps) {
  return <NavIcon {...props}><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" style={accentFill} /></NavIcon>;
}

/** Two sliders; one knob is the accent. */
export function SettingsIcon(props: IconProps) {
  return <NavIcon {...props}><path d="M3.5 8h9M18.5 8h2M3.5 16h2M11.5 16h9" /><circle cx="15.5" cy="8" r="2.8" style={accent} /><circle cx="8.5" cy="16" r="2.8" /></NavIcon>;
}
