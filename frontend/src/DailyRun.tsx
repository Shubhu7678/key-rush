import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { keySound } from './sound';
import { calculateMetrics } from './metrics';
import { addSample, type Sample } from './recording';
import { useBusy } from './busy';
import { withIndent } from './ownText';
import type { RunResult } from './TypingRun';

interface Props {
  passage: string;
  /** The speed being chased, shown as the lead or gap while typing. */
  pace: { wpm: number; label: string } | null;
  heading: React.ReactNode;
  onFinish: (result: RunResult) => void;
  /** A text of the player's own: it can be long and have lines, so it stays in a box that moves along. */
  scrolls?: boolean;
}

/** The passage itself is the typing surface: the first key starts the clock. */
export default function DailyRun({ passage, pace, heading, onFinish, scrolls = false }: Props) {
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const caret = useRef<HTMLElement>(null);
  const samples = useRef<Sample[]>([]);
  const done = useRef(false);

  const running = startedAt !== null;
  useBusy(running ? 'test' : null);
  const elapsed = running ? Math.max(0, now - startedAt) / 1000 : 0;
  const metrics = calculateMetrics(passage, typed, Math.max(1, elapsed));
  // The first two seconds swing too wildly to compare.
  const lead = pace && elapsed >= 2 ? Math.round(metrics.wpm - pace.wpm) : null;

  useEffect(() => {
    // On touch screens focusing waits for a tap, or the keyboard would cover the page on arrival.
    if (window.matchMedia?.('(pointer: fine)').matches) input.current?.focus({ preventScroll: true });
    const typeAnywhere = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;
      if (target.closest('input, textarea, select, button, a, summary, [role="dialog"]')) return;
      input.current?.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', typeAnywhere);
    return () => document.removeEventListener('keydown', typeAnywhere);
  }, []);

  useEffect(() => {
    if (startedAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  const placeCaret = () => {
    const character = text.current?.querySelectorAll<HTMLElement>('span')[typed.length];
    if (!character || !caret.current) return;
    caret.current.style.height = `${character.offsetHeight}px`;
    caret.current.style.transform = `translate(${character.offsetLeft}px, ${character.offsetTop}px)`;
    const box = text.current!;
    if (!scrolls) return;
    // The line being typed is kept second from the top.
    const line = Number.parseFloat(getComputedStyle(box).lineHeight);
    box.scrollTop = Math.max(0, Math.round(character.offsetTop / line) - 1) * line;
  };
  useLayoutEffect(placeCaret);
  useEffect(() => {
    window.addEventListener('resize', placeCaret);
    document.fonts?.ready.then(placeCaret);
    return () => window.removeEventListener('resize', placeCaret);
  });

  function restart() {
    samples.current = [];
    done.current = false;
    setTyped('');
    setStartedAt(null);
    input.current?.focus({ preventScroll: true });
  }

  function handleTyping(event: FormEvent<HTMLTextAreaElement>) {
    if (done.current) return;
    const value = event.currentTarget.value;
    const next = (scrolls ? withIndent(passage, typed, value) : value).slice(0, passage.length);
    const time = Date.now();
    const start = startedAt ?? time;
    if (startedAt === null) { setStartedAt(time); setNow(time); }
    keySound(passage, typed, next);
    setTyped(next);
    addSample(samples.current, time - start, next.length);
    if (next.length >= passage.length) {
      done.current = true;
      const seconds = Math.max(1, Math.round((time - start) / 1000));
      onFinish({ typed: next, metrics: calculateMetrics(passage, next, seconds), seconds, samples: samples.current });
    }
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (running) restart(); else event.currentTarget.blur();
  }

  // Redrawn for each key, not for each tick of the clock. Split by unit, as the typed text is, so an emoji cannot shift the rest.
  const characters = useMemo(() => passage.split('').map((character, index) => {
    const value = typed[index];
    const state = value === undefined ? '' : value === character ? 'dr-ok' : 'dr-bad';
    return <span className={character === '\n' ? `${state} dr-line` : state} key={index}>{character}</span>;
  }), [passage, typed]);

  return (
    <section className={`dr-run ${running ? 'dr-running' : ''}`} aria-label={scrolls ? 'Your text' : 'Today’s passage'}>
      {running ? (
        <dl className="dr-live">
          <div className="dr-count"><dd>{Math.floor(elapsed)}</dd><dt>seconds</dt></div>
          <div><dd>{Math.round(metrics.wpm)}</dd><dt>wpm</dt></div>
          <div><dd>{metrics.accuracy}%</dd><dt>accuracy</dt></div>
          {lead !== null && <div className={lead >= 0 ? 'dr-ahead' : 'dr-behind'}><dd>{lead >= 0 ? `+${lead}` : lead}</dd><dt>vs {pace!.label}</dt></div>}
        </dl>
      ) : heading}

      <div className={`dr-text ${scrolls ? 'dr-scrolls' : ''} ${focused ? 'dr-focused' : ''}`} ref={text} onClick={() => input.current?.focus()}>
        {characters}
        <i className="fx-caret" ref={caret} aria-hidden="true" />
      </div>
      <textarea ref={input} className="typing-input" value={typed} onChange={handleTyping} onKeyDown={handleKey} onPaste={(event) => event.preventDefault()} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} aria-label="Type the passage shown above" autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} rows={1} />

      <div className="fx-hint">
        {!running && <span className="fx-hint-lead fx-desktop">Start typing to begin</span>}
        {!running && <button type="button" className="primary-button dr-touch-start" onClick={() => input.current?.focus()}>{scrolls ? 'Start typing' : 'Start today’s run'}</button>}
        {running && <button type="button" onClick={restart}><kbd>Esc</kbd> restart</button>}
      </div>
    </section>
  );
}

/** Speed over the run, against the pace being chased. */
export function DailyGraph({ samples, seconds, pace }: { samples: Sample[]; seconds: number; pace: { wpm: number; label: string } | null }) {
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
      <figcaption><span>Speed during the run · peak {Math.round(peak)} WPM</span>{pace && <span>┄ {pace.label} {Math.round(pace.wpm)}</span>}</figcaption>
      <svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label={`Speed over the run, peaking at ${Math.round(peak)} words per minute`}>
        <polygon points={`0,120 ${line} 600,120`} />
        {pace && <line x1="0" x2="600" y1={y(pace.wpm)} y2={y(pace.wpm)} />}
        <polyline points={line} pathLength={1} />
      </svg>
    </figure>
  );
}
