import { t } from '../lib/i18n';

/** Centre and radius of the half circle, in the drawing's own units. */
const CX = 250;
const CY = 236;
const R = 200;
const TICKS = 60;

/** A short line across the dial at `share` of the way round, between two distances from the centre. */
function tick(share: number, inner: number, outer: number) {
  const angle = Math.PI * (1 - share);
  const point = (radius: number) => `${(CX + radius * Math.cos(angle)).toFixed(2)} ${(CY - radius * Math.sin(angle)).toFixed(2)}`;
  return `M${point(inner)}L${point(outer)}`;
}

/** The speed as a half circle of ticks that light up to `value`, with a mark at the player's best. */
export default function SpeedDial({ value, wpm, max, best, caption }: { value: number; wpm: number; max: number; best: number; caption?: string }) {
  const lit = Math.round(Math.min(1, value / max) * TICKS);
  const mark = Math.min(1, best / max);
  const angle = Math.PI * (1 - mark);
  return (
    <div className="dial">
      <svg viewBox="0 0 500 262" aria-hidden="true">
        {Array.from({ length: TICKS + 1 }, (_, index) => (
          <path key={index} className={index <= lit && value > 0 ? 'dial-lit' : ''} d={tick(index / TICKS, index === lit && value > 0 ? R - 26 : R - 18, R)} />
        ))}
        {best > 0 && (
          <g className="dial-best">
            <path d={tick(mark, R + 7, R + 19)} />
            <text x={CX + (R + 29) * Math.cos(angle)} y={CY - (R + 29) * Math.sin(angle) + 4} textAnchor={mark > 0.55 ? 'start' : mark < 0.45 ? 'end' : 'middle'}>{t('Best {0}', Math.round(best))}</text>
          </g>
        )}
        <text className="dial-end" x={CX - R + 9} y="259" textAnchor="middle">0</text>
        <text className="dial-end" x={CX + R - 9} y="259" textAnchor="middle">{max}</text>
      </svg>
      <p className="dial-score">
        <strong aria-hidden="true">{Math.round(value)}</strong><span className="visually-hidden">{wpm}</span><span>{t('WPM')}</span>
        {caption && <small>{caption}</small>}
      </p>
    </div>
  );
}
