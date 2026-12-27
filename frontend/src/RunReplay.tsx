import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { biggestDrop, perSecond, typedAt, type Replay } from './replay';

/** How much of the passage is drawn either side of the cursor; the line clips the rest. */
const AROUND = 100;

/** The latest speed test played back as it was typed, with the speed of every second. */
export default function RunReplay({ replay }: { replay: Replay }) {
  const end = replay.seconds * 1000;
  const [time, setTime] = useState(end);
  const [playing, setPlaying] = useState(false);
  const seconds = useMemo(() => perSecond(replay), [replay]);
  const drop = useMemo(() => biggestDrop(seconds), [seconds]);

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
  const top = Math.max(20, ...seconds.map((item) => item.soFar));
  const atEnd = time >= end;
  // Chart positions in percent: each second sits in the middle of its own column.
  const x = (second: number) => ((second + 0.5) / seconds.length) * 100;
  const y = (wpm: number) => 92 - (wpm / top) * 84;

  const points = seconds.map((item, second) => `${x(second)},${y(item.soFar)}`);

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
    <section className="rp" aria-labelledby="rp-title">
      <header className="rp-head">
        <button type="button" className="rp-play" onClick={toggle} aria-label={playing ? 'Pause replay' : atEnd ? 'Watch replay' : 'Play replay'}>
          {playing ? <Pause size={15} aria-hidden="true" /> : atEnd ? <RotateCcw size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
        </button>
        <div>
          <h2 id="rp-title">Replay</h2>
          <p>Second {index + 1} of {seconds.length} · {current.wpm} WPM in this second{current.mistakes > 0 && <span> · {current.mistakes} {current.mistakes === 1 ? 'mistake' : 'mistakes'}</span>}</p>
        </div>
        <p className="rp-speed"><b>{current.soFar}</b> WPM</p>
      </header>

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

      <div className="rp-chart">
        {drop && <span className="rp-band" style={{ left: `${(drop.index / seconds.length) * 100}%`, width: `${(3 / seconds.length) * 100}%` }} aria-hidden="true" />}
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
            title={`Second ${second + 1} · ${item.soFar} WPM${item.mistakes ? ` · ${item.mistakes} wrong` : ''}`}
            onClick={() => jump(second)}
          >
            {item.mistakes > 0 && <em />}
          </button>
        ))}
      </div>
      <p className="rp-scale" aria-hidden="true"><span>0s</span><span>Your WPM as the test went on · Red dot: mistake</span><span>{label(replay.seconds)}</span></p>

      {drop && (
        <p className="rp-note">
          <span>Biggest slowdown at <b>second {drop.index + 1}</b>: your pace fell from {drop.from} to {drop.to} WPM</span>
          <button type="button" onClick={() => { setTime(Math.max(0, seconds[drop.index].at * 1000 - 3000)); setPlaying(true); }}>
            <Play size={11} aria-hidden="true" /> Watch
          </button>
        </p>
      )}
    </section>
  );
}
