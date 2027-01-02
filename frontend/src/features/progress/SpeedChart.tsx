import { useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { SavedSession } from '../../api';
import { LOCALE, t, tx } from '../../lib/i18n';

const SPEED_MODES = new Set(['time', 'words', 'quote', 'race', 'daily']);

// A run this slow is someone who walked away from the test, not their typing speed.
const ABANDONED_WPM = 10;
const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;

export default function SpeedChart({ sessions }: { sessions: SavedSession[] }) {
  const runs = sessions.filter((session) => SPEED_MODES.has(session.mode) && !session.lessonId.startsWith('lesson-') && session.wpm >= ABANDONED_WPM).slice(0, 20).reverse();
  const [hover, setHover] = useState<number | null>(null);
  if (runs.length < 2) {
    return (
      <div className="pg-chart-empty">
        <svg viewBox="0 0 300 80" aria-hidden="true"><path d="M0 70 C40 66 60 58 90 54 S150 40 180 34 S250 18 300 10" /></svg>
        <strong>{t('Your speed chart starts here')}</strong>
        <span>{t('Finish {0} more speed test or race {1} to see how fast you’re improving.', 2 - runs.length, runs.length ? t('run') : t('runs'))}</span>
      </div>
    );
  }
  const speeds = runs.map((run) => run.wpm);
  const span = Math.min(5, Math.floor(runs.length / 2));
  const recent = average(speeds.slice(-Math.max(1, Math.min(5, runs.length))));
  const change = Math.round(average(speeds.slice(-span)) - average(speeds.slice(0, span)));
  const best = Math.max(...speeds);
  // The line doesn't need to start at zero, and starting near the slowest run shows the movement.
  const floor = Math.max(0, Math.floor((Math.min(...speeds) - 10) / 10) * 10);
  const top = Math.ceil((best + 6) / 10) * 10;
  const x = (index: number) => index / (runs.length - 1) * 100;
  const y = (wpm: number) => 100 - (wpm - floor) / (top - floor) * 100;
  const line = speeds.map((wpm, index) => `${index ? 'L' : 'M'}${x(index)} ${y(wpm)}`).join(' ');
  const active = hover === null ? null : runs[hover];

  return (
    <div className="tt tt-body sp">
      <div>
        <p className="tt-now">{tx('{0} wpm lately', <strong>{Math.round(recent)}</strong>)}</p>
        <p className="tt-note">{t('Average of your last {0} speed tests and races', Math.max(1, Math.min(5, runs.length)))}</p>
        <div className="tt-rows">
          <p><span>{t('Best of these')}</span><span>{tx('{0} wpm', <b>{Math.round(best)}</b>)}</span></p>
          {change !== 0 && <p><span>{t('Trend')}</span><span className={change > 0 ? 'sp-up' : 'sp-down'}>
            {change > 0 ? <TrendingUp size={17} aria-hidden="true" /> : <TrendingDown size={17} aria-hidden="true" />}
            {tx('{0} wpm', <b>{change > 0 ? '+' : ''}{change}</b>)}
          </span></p>}
        </div>
      </div>
      <div className="pg-chart">
      <div className="pg-chart-plot"
        onMouseMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(runs.length - 1, Math.round((event.clientX - box.left) / box.width * (runs.length - 1)))));
        }}
        onMouseLeave={() => setHover(null)}>
        {[top, Math.round((top + floor) / 2), floor].map((value) => (
          <span className="pg-chart-grid" key={value} style={{ top: `${y(value)}%` }}><i>{value}</i></span>
        ))}
        <span className="pg-chart-best sp-avg" style={{ top: `${y(recent)}%` }}><i>{t('Average {0}', Math.round(recent))}</i></span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={t('Speed over your last {0} runs, from {1} to {2} WPM', runs.length, Math.round(speeds[0]), Math.round(speeds[speeds.length - 1]))}>
          <path className="pg-chart-area" d={`${line} L100 100 L0 100 Z`} />
          <path className="pg-chart-line" d={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {speeds.map((wpm, index) => (
          <span className={`sp-dot ${wpm === best ? 'sp-dot-best' : ''}`} key={runs[index]._id} style={{ left: `${x(index)}%`, top: `${y(wpm)}%` }} />
        ))}
        {active && hover !== null && (
          <>
            <span className="pg-chart-cross" style={{ left: `${x(hover)}%` }} />
            <span className="pg-chart-dot" style={{ left: `${x(hover)}%`, top: `${y(active.wpm)}%` }} />
            <span className={`pg-chart-tip ${x(hover) > 70 ? 'pg-chart-tip-left' : ''}`} style={{ left: `${x(hover)}%`, top: `${y(active.wpm)}%` }}>
              <strong>{t('{0} WPM', Math.round(active.wpm))}</strong>
              <span>{t('{0}% accuracy · {1}', Math.round(active.accuracy), active.mode === 'race' ? t('race') : active.mode === 'daily' ? t('daily challenge') : t('{0} test', t(active.mode)))}</span>
              <span>{new Date(active.createdAt).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' })}</span>
            </span>
          </>
        )}
      </div>
      <div className="pg-chart-axis"><span>{t('{0} runs ago', runs.length)}</span><span>{t('Latest')}</span></div>
      </div>
    </div>
  );
}
