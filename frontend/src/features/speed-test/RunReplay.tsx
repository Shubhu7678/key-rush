import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useSeen } from '../../components/motion';
import { peakOf, perSecond, typedAt, type Replay } from '../../lib/replay';

/** How much of the passage is drawn either side of the cursor; the line clips the rest. */
const AROUND = 100;

/**
 * The latest speed test played back as it was typed, with the speed of every second.
 * With `side`, the result screen's version: the graph on the left, the replay line and `side` on the right.
 */
export default function RunReplay({ replay, side }: { replay: Replay; side?: ReactNode }) {
  const titled = side === undefined;
  const end = replay.seconds * 1000;
  const [time, setTime] = useState(end);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const seconds = useMemo(() => perSecond(replay), [replay]);
  const peak = useMemo(() => peakOf(seconds), [seconds]);
  const [ref, seen] = useSeen<HTMLElement>();

  // A newer run starts from its own end, not wherever the last one was paused.
  useEffect(() => { setTime(end); setPlaying(false); }, [replay, end]);

  useEffect(() => {
    if (!playing) return;
    let last = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const passed = now - last;
      last = now;
      setTime((current) => Math.min(end, current + passed));
    }, 50);
    return () => window.clearInterval(timer);
  }, [playing, end]);

  useEffect(() => { if (time >= end) setPlaying(false); }, [time, end]);

  const found = seconds.findIndex((item) => time <= item.at * 1000);
  const index = found < 0 ? seconds.length - 1 : found;
  const current = seconds[index];
  const typed = typedAt(replay.keys, time);
  const from = Math.max(0, typed.length - AROUND);
  // Scaled to the run's own range, so that rises and dips can be seen.
  const top = Math.max(20, ...seconds.map((item) => item.soFar));
  // A little air under the line for the mistake dots, and never so close in that a steady run looks wild.
  const lowest = Math.min(...seconds.map((item) => item.soFar));
  const floor = Math.max(0, lowest - Math.max(8, (top - lowest) * 0.3));
  const atEnd = time >= end;
  // Chart positions in percent: each second sits in the middle of its own column.
  const x = (second: number) => ((second + 0.5) / seconds.length) * 100;
  const y = (wpm: number) => 90 - ((wpm - floor) / (top - floor || 1)) * 80;
  const shown = hovered !== null && seconds[hovered] ? hovered : index;

  // Corners are rounded off, but the line still passes through every second.
  const line = (count: number) => seconds.slice(0, count).map((item, second) => {
    const [toX, toY] = [x(second), y(item.soFar)];
    if (second === 0) return `M${toX} ${toY}`;
    const middle = (x(second - 1) + toX) / 2;
    return `C${middle} ${y(seconds[second - 1].soFar)} ${middle} ${toY} ${toX} ${toY}`;
  }).join('');

  function toggle() {
    if (atEnd) setTime(0);
    setPlaying(!playing);
  }

  function jump(second: number) {
    setPlaying(false);
    setTime(seconds[second].at * 1000);
  }

  const label = (at: number) => `${Math.round(at * 10) / 10}s`;

  return (
    <section ref={ref} className={titled ? `rp rp-titled ${seen ? 'rp-seen' : ''}` : 'rp rp-result'} aria-label="Last test replay">
      {titled && <header className="rp-head"><h2>Last test</h2><p className="rp-speed"><b>{current.soFar}</b> WPM</p></header>}
      <div className="rp-side">
        <div className="rp-top">
          <button type="button" className="rp-play" onClick={toggle} aria-label={playing ? 'Pause replay' : atEnd ? 'Watch replay' : 'Play replay'}>
            {playing ? <Pause size={14} aria-hidden="true" /> : atEnd ? <RotateCcw size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
          </button>
          <div className="rp-line" aria-hidden="true">
            {/* one character is 1ch wide, so sliding by the count typed keeps the cursor still */}
            <p style={{ transform: `translateX(-${typed.length - from}ch)` }}>
              {Array.from(replay.text.slice(from, typed.length + AROUND), (character, offset) => {
                const position = from + offset;
                const state = position >= typed.length ? '' : typed[position] === character ? 'rp-right' : 'rp-wrong';
                return <span key={position} className={state}>{character}</span>;
              })}
            </p>
            <i />
          </div>
        </div>
        {side}
      </div>

      <div className="rp-graph">
        <div className="rp-chart" onMouseLeave={() => setHovered(null)}>
          <i className="rp-peak" style={{ left: `${x(peak.index)}%`, top: `${y(peak.wpm)}%` }} aria-hidden="true" />
          <span className={`rp-peak-label ${x(peak.index) > 75 ? 'rp-peak-left' : ''}`} style={{ left: `${x(peak.index)}%`, top: `${y(peak.wpm)}%` }} aria-hidden="true">{peak.wpm} peak</span>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path className="rp-ahead" d={line(seconds.length)} />
            <path className="rp-done" d={line(index + 1)} />
          </svg>
          <i className="rp-dot" style={{ left: `${x(index)}%`, top: `${y(current.soFar)}%` }} aria-hidden="true" />
          {seconds.map((item, second) => (
            <button
              key={item.at}
              type="button"
              className={second === index ? 'rp-on' : ''}
              aria-label={`Second ${second + 1}: ${item.soFar} WPM, ${item.mistakes} mistakes`}
              onMouseEnter={() => setHovered(second)}
              onClick={() => jump(second)}
            >
              {item.mistakes > 0 && <em style={{ '--at': second / seconds.length } as CSSProperties} />}
            </button>
          ))}
        </div>
        <p className="rp-scale" aria-hidden="true">
          <span>0s</span>
          <span className="rp-read">
            Second {shown + 1} · <b>{seconds[shown].soFar} WPM</b>{seconds[shown].mistakes > 0 && <em> · {seconds[shown].mistakes} wrong</em>}
          </span>
          <span>{label(replay.seconds)}</span>
        </p>
      </div>
    </section>
  );
}
