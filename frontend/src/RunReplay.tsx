import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, TrendingUp } from 'lucide-react';
import { peakOf, perSecond, typedAt, type Replay } from './replay';

/** How much of the passage is drawn either side of the cursor; the line clips the rest. */
const AROUND = 100;

/** The latest speed test played back as it was typed, with the speed of every second. */
export default function RunReplay({ replay }: { replay: Replay }) {
  const end = replay.seconds * 1000;
  const [time, setTime] = useState(end);
  const [playing, setPlaying] = useState(false);
  // Set while the run is being watched from its peak, so that button can offer to pause.
  const [fromPeak, setFromPeak] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const seconds = useMemo(() => perSecond(replay), [replay]);
  const peak = useMemo(() => peakOf(seconds), [seconds]);

  // A newer run starts from its own end, not wherever the last one was paused.
  useEffect(() => { setTime(end); setPlaying(false); setFromPeak(false); }, [replay, end]);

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
  const floor = Math.max(0, Math.min(...seconds.map((item) => item.soFar)) - 20);
  const atEnd = time >= end;
  // Chart positions in percent: each second sits in the middle of its own column.
  const x = (second: number) => ((second + 0.5) / seconds.length) * 100;
  const y = (wpm: number) => 90 - ((wpm - floor) / (top - floor || 1)) * 80;
  const shown = hovered !== null && seconds[hovered] ? hovered : index;

  const points = seconds.map((item, second) => `${x(second)},${y(item.soFar)}`);

  const fell = peak.wpm - peak.low.wpm;
  const watching = playing && fromPeak;

  function watchPeak() {
    if (watching) { setPlaying(false); return; }
    // Two seconds of run-up, then on to the end so the fall is seen.
    setTime(Math.max(0, (seconds[peak.index].at - 2) * 1000));
    setFromPeak(true);
    setPlaying(true);
  }

  function toggle() {
    setFromPeak(false);
    if (atEnd) setTime(0);
    setPlaying(!playing);
  }

  function jump(second: number) {
    setPlaying(false);
    setTime(seconds[second].at * 1000);
  }

  const label = (at: number) => `${Math.round(at * 10) / 10}s`;

  return (
    <section className="rp" aria-labelledby="rp-title">
      <h2 id="rp-title">Last test replay</h2>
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
        <p className="rp-speed"><b>{current.soFar}</b> WPM</p>
      </div>

      <div className="rp-chart" onMouseLeave={() => setHovered(null)}>
        {/* everything after the peak, with the peak itself ringed */}
        <span className="rp-band" style={{ left: `${x(peak.index)}%`, right: 0 }} aria-hidden="true" />
        <i className="rp-peak" style={{ left: `${x(peak.index)}%`, top: `${y(peak.wpm)}%` }} aria-hidden="true" />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline className="rp-ahead" points={points.join(' ')} />
          <polyline className="rp-done" points={points.slice(0, index + 1).join(' ')} />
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
            {item.mistakes > 0 && <em />}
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

      <div className="rp-note">
        <TrendingUp size={15} aria-hidden="true" />
        <p>
          Peaked at second {peak.index + 1}: <b>{peak.wpm} WPM</b>
          {fell > 0 ? <>, then dropped to <b>{peak.low.wpm}</b> at second {peak.low.index + 1}{peak.end > peak.low.wpm && <span> · finished at {peak.end}</span>}</>
            : peak.index === seconds.length - 1 ? <span> · you finished at your fastest</span>
              : <span> · held to the end</span>}
        </p>
        <button type="button" onClick={watchPeak}>
          {watching ? <><Pause size={12} aria-hidden="true" /> Pause</> : <><Play size={12} aria-hidden="true" /> Watch it</>}
        </button>
      </div>
    </section>
  );
}
