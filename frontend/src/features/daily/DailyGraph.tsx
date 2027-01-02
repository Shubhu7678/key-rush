import type { Sample } from '../practice/recording';
import { t } from '../../lib/i18n';

/** Speed over the run, against the pace being chased. */
export default function DailyGraph({ samples, seconds, pace }: { samples: Sample[]; seconds: number; pace: { wpm: number; label: string } | null }) {
  const speeds: number[] = [];
  for (let second = 2; second <= seconds; second += 1) {
    let chars = 0;
    for (const [ms, count] of samples) { if (ms > second * 1000) break; chars = count; }
    speeds.push((chars / 5) * (60 / second));
  }
  if (speeds.length < 3) return null;
  const peak = Math.max(...speeds);
  const top = Math.ceil(Math.max(peak, pace?.wpm ?? 0) / 20) * 20 || 20;
  const y = (wpm: number) => 116 - (wpm / top) * 108;
  const line = speeds.map((wpm, index) => `${(index / (speeds.length - 1)) * 600},${y(wpm)}`).join(' ');
  return (
    <figure className="fx-graph dr-graph">
      <figcaption><span>{t('Speed during the run · peak {0} WPM', Math.round(peak))}</span>{pace && <span>┄ {pace.label} {Math.round(pace.wpm)}</span>}</figcaption>
      <svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label={t('Speed over the run, peaking at {0} words per minute', Math.round(peak))}>
        <polygon points={`0,120 ${line} 600,120`} />
        {pace && <line x1="0" x2="600" y1={y(pace.wpm)} y2={y(pace.wpm)} />}
        <polyline points={line} pathLength={1} />
      </svg>
    </figure>
  );
}
