import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useBusy } from './busy';
import { keySound } from './sound';
import { calculateMetrics, type TypingMetrics } from './metrics';
import { addSample, type Sample } from './recording';

export interface RunResult {
  typed: string;
  metrics: TypingMetrics;
  seconds: number;
  samples: Sample[];
}

/**
 * One focused typing attempt. The clock starts on the first key, and the run ends when the passage is
 * finished or, if `limitSeconds` is given, when time runs out.
 */
export default function TypingRun({ passage, limitSeconds, onFinish }: { passage: string; limitSeconds?: number; onFinish: (result: RunResult) => void }) {
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const samples = useRef<Sample[]>([]);
  const typedRef = useRef('');
  const done = useRef(false);
  useBusy(startedAt === null ? null : 'test');
  const elapsed = startedAt === null ? 0 : Math.max(0, now - startedAt) / 1000;
  const metrics = calculateMetrics(passage, typed, Math.max(1, elapsed));

  function finish(endedAt: number, start: number) {
    if (done.current) return;
    done.current = true;
    const seconds = Math.max(1, Math.round((endedAt - start) / 1000));
    const text = typedRef.current;
    onFinish({ typed: text, metrics: calculateMetrics(passage, text, seconds), seconds, samples: samples.current });
  }

  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);

  useEffect(() => {
    if (startedAt === null) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (limitSeconds && time - startedAt >= limitSeconds * 1000) finish(startedAt + limitSeconds * 1000, startedAt);
    }, 100);
    return () => window.clearInterval(timer);
  });

  function handleTyping(event: FormEvent<HTMLTextAreaElement>) {
    if (done.current) return;
    const next = event.currentTarget.value.slice(0, passage.length);
    const time = Date.now();
    const start = startedAt ?? time;
    if (startedAt === null) { setStartedAt(time); setNow(time); }
    keySound(passage, typedRef.current, next);
    typedRef.current = next;
    setTyped(next);
    addSample(samples.current, time - start, next.length);
    if (next.length >= passage.length) finish(time, start);
  }

  return (
    <div className="run-box" onClick={() => input.current?.focus()}>
      <dl className="run-live">
        <div><dt>{limitSeconds ? 'Time left' : 'Time'}</dt><dd>{limitSeconds ? Math.max(0, Math.ceil(limitSeconds - elapsed)) : Math.floor(elapsed)}s</dd></div>
        <div><dt>Speed</dt><dd>{Math.round(metrics.wpm)} <small>WPM</small></dd></div>
        <div><dt>Accuracy</dt><dd>{metrics.accuracy}%</dd></div>
      </dl>
      <div className="race-prompt">
        {Array.from(passage).map((character, index) => {
          const value = typed[index];
          const state = value === undefined ? (index === typed.length ? ' race-char-current' : '') : value === character ? ' race-char-correct' : ' race-char-wrong';
          return <span className={`race-char${state}`} key={index}>{character}</span>;
        })}
      </div>
      <textarea ref={input} className="typing-input" value={typed} onChange={handleTyping} aria-label="Type the text shown above" autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} rows={1} />
      {startedAt === null && <p className="run-hint">The clock starts when you type the first letter.</p>}
    </div>
  );
}
