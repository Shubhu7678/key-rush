import { useEffect, useState } from 'react';
import type { GuestSummary } from '../../lib/guestRuns';

const LINES = ['learn to type', 'without looking down'];
const FULL = LINES.join('\n');
/** The typing rests here, with the next key lit and waiting. */
const REST = FULL.indexOf('ooking');
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** The headline types itself once, then waits on the next key. */
export function TypingLine() {
  const [typed, setTyped] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? REST : 0));
  useEffect(() => {
    if (typed >= REST) return;
    const timer = window.setTimeout(() => setTyped((count) => count + 1), typed === 0 ? 500 : 95);
    return () => window.clearTimeout(timer);
  }, [typed]);
  const next = FULL[typed];
  const isSpace = next === ' ' || next === '\n';
  let offset = 0;
  return (
    <>
      <p className="tl-text">
        <span className="visually-hidden">Learn to type without looking down</span>
        {LINES.map((line) => {
          const start = offset;
          offset += line.length + 1;
          const done = Math.min(line.length, Math.max(0, typed - start));
          const here = typed >= start && typed <= start + line.length;
          return (
            <span className="tl-line" aria-hidden="true" key={line}>
              <span>{line.slice(0, done)}</span>{here && <i className="tl-caret" />}<span className="tl-rest">{line.slice(done)}</span>
            </span>
          );
        })}
      </p>
      <div className="tl-keys" aria-hidden="true">
        {ROWS.map((row) => (
          <div key={row}>{[...row].map((key) => <kbd key={key} className={`${key === next ? 'tl-next' : ''} ${key === 'f' || key === 'j' ? 'tl-home' : ''}`}>{key.toUpperCase()}</kbd>)}</div>
        ))}
        <div><kbd className={`tl-space ${isSpace ? 'tl-next' : ''}`} /></div>
      </div>
    </>
  );
}

/** What a guest has already done on this device, as the reason to make an account. */
export function KeepProgress({ summary }: { summary: GuestSummary }) {
  const { best, tests, accuracy, streak, minutes, recent } = summary;
  const top = Math.max(...recent);
  const low = Math.min(...recent);
  // The slowest bar keeps a third of the height, so small differences still show.
  const height = (wpm: number) => (top === low ? 100 : 34 + ((wpm - low) / (top - low)) * 66);
  const topIndex = recent.lastIndexOf(top);
  return (
    <>
      <div className="kp-copy">
        {/* A first slow score is not something to put in a headline. */}
        <h2>{best >= 20 ? <>You reached <span>{best} WPM</span>.</> : <>You’ve made <span>a start</span>.</>}<br />Don’t lose it.</h2>
        <p>{tests === 1 ? 'This test is' : 'These tests are'} saved only on this device. A free account keeps {tests === 1 ? 'it' : 'them'} for good.</p>
      </div>
      <div className="kp-card">
        {recent.length >= 3 && (
          <div className="kp-bars" role="img" aria-label={`Your last ${recent.length} tests in words per minute: ${recent.join(', ')}`}>
            {recent.map((wpm, index) => <span key={index} className={index === topIndex ? 'kp-top' : ''}>{wpm}<i><i style={{ height: `${height(wpm)}%` }} /></i></span>)}
          </div>
        )}
        <dl className="kp-stats">
          <div><dt>{tests === 1 ? 'test' : 'tests'}</dt><dd>{tests}</dd></div>
          {accuracy >= 80 && <div><dt>accuracy</dt><dd>{accuracy}%</dd></div>}
          {streak >= 2
            ? <div><dt>streak</dt><dd>{streak} days</dd></div>
            : <div><dt>of practice</dt><dd>{minutes} min</dd></div>}
        </dl>
      </div>
    </>
  );
}
