import { useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { SavedSession } from '../../api';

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
        <strong>Your speed chart starts here</strong>
        <span>Finish {2 - runs.length} more speed test or race {runs.length ? 'run' : 'runs'} to see how fast you’re improving.</span>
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
        <p className="tt-now"><strong>{Math.round(recent)}</strong> wpm lately</p>
        <p className="tt-note">Average of your last {Math.max(1, Math.min(5, runs.length))} speed tests and races</p>
        <div className="tt-rows">
          <p><span>Best of these</span><span><b>{Math.round(best)}</b> wpm</span></p>
          {change !== 0 && <p><span>Trend</span><span className={change > 0 ? 'sp-up' : 'sp-down'}>
            {change > 0 ? <TrendingUp size={17} aria-hidden="true" /> : <TrendingDown size={17} aria-hidden="true" />}
            <b>{change > 0 ? '+' : ''}{change}</b> wpm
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
        <span className="pg-chart-best sp-avg" style={{ top: `${y(recent)}%` }}><i>Average {Math.round(recent)}</i></span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Speed over your last ${runs.length} runs, from ${Math.round(speeds[0])} to ${Math.round(speeds[speeds.length - 1])} WPM`}>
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
              <strong>{Math.round(active.wpm)} WPM</strong>
              <span>{Math.round(active.accuracy)}% accuracy · {active.mode === 'race' ? 'race' : active.mode === 'daily' ? 'daily challenge' : `${active.mode} test`}</span>
              <span>{new Date(active.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
            </span>
          </>
        )}
      </div>
      <div className="pg-chart-axis"><span>{runs.length} runs ago</span><span>Latest</span></div>
      </div>
    </div>
  );
}
