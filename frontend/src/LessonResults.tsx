import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RotateCcw, Sparkles, Swords, TrendingUp, Trophy } from 'lucide-react';
import { missedFrom, wrongStrokes } from './drill';
import { getKeyHint } from './fingers';
import { recommendLessonForKey, type KeyStat } from './keyStats';
import { lessons, type Lesson } from './lessons';
import type { TypingMetrics } from './metrics';
import { levelInfo } from './progress';
import type { Replay } from './replay';
import { PASSING_ACCURACY, getResultHeadline, getWeakKeys } from './results';
import RunReplay from './RunReplay';
import WeakKeyDrill from './WeakKeyDrill';

interface LessonResultsProps {
  /** null for a speed test, which belongs to no lesson */
  lesson: Lesson | null;
  metrics: TypingMetrics;
  keyStats: KeyStat[];
  earnedXp: number | null;
  saveMessage: string;
  signedIn: boolean;
  onRetry: () => void;
  onNext: () => void;
  onSelectLesson: (lessonId: string) => void;
  seconds: number;
  /** The player's record before this run, for this same test or lesson. 0 when there is none. */
  previousBest: number;
  /** XP before this run; null for guests. */
  totalXp: number | null;
  /** Speed tests only: opens the share / challenge dialog. */
  onShare?: () => void;
  /** Speed tests only: how the run was typed, for the replay and the missed-key practice. */
  replay?: Replay | null;
}

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from 0 up to the result, fast at first and settling at the end. */
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(() => (reducedMotion() ? target : 0));
  useEffect(() => {
    if (reducedMotion()) { setValue(target); return; }
    let frame = 0;
    const startedAt = performance.now();
    const step = (time: number) => {
      const share = Math.min(1, (time - startedAt) / duration);
      setValue(target * (1 - (1 - share) ** 3));
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return Math.round(value);
}

const CONFETTI_COLORS = ['#f5c542', '#ffffff', '#5b8def', '#3fb950', '#f0713a'];

export function Confetti({ pieces }: { pieces: number }) {
  // Positions are fixed when the result appears, so re-renders don't reshuffle the pieces mid-fall.
  const [items] = useState(() => Array.from({ length: pieces }, (_, index) => ({
    left: Math.random() * 100,
    delay: Math.random() * .5,
    duration: 1.6 + Math.random() * 1.4,
    drift: (Math.random() - .5) * 140,
    spin: (Math.random() - .5) * 900,
    color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  })));
  return (
    <span className="confetti" aria-hidden="true">
      {items.map((item, index) => (
        <i key={index} style={{ left: `${item.left}%`, background: item.color, animationDelay: `${item.delay}s`, animationDuration: `${item.duration}s`, ['--drift' as string]: `${item.drift}px`, ['--spin' as string]: `${item.spin}deg` }} />
      ))}
    </span>
  );
}

/** Takes over the typing box when a run ends. */
export default function LessonResults({ lesson, metrics, keyStats, earnedXp, saveMessage, signedIn, onRetry, onNext, onSelectLesson, onShare, seconds, previousBest, totalXp, replay }: LessonResultsProps) {
  const [before] = useState(() => ({ best: previousBest, xp: totalXp }));
  const weakKeys = getWeakKeys(keyStats);
  const nothingTyped = metrics.typedCharacters === 0;
  const passed = !nothingTyped && metrics.accuracy >= PASSING_ACCURACY;
  const drill = weakKeys[0] ? recommendLessonForKey(weakKeys[0].key, lessons) : undefined;
  const nextLabel = !lesson ? 'New test' : lesson.number === lessons.length ? 'Back to lesson 1' : 'Next lesson';
  const headline = nothingTyped ? 'No keys typed' : getResultHeadline(metrics.accuracy, lesson ? 'lesson' : 'test');

  const wpm = Math.round(metrics.wpm);
  const shownWpm = useCountUp(wpm);
  const shownAccuracy = useCountUp(Math.round(metrics.accuracy));
  const isRecord = passed && before.best > 0 && wpm > Math.round(before.best);
  const isFirst = passed && before.xp !== null && before.best === 0;
  const gained = earnedXp ?? 0;
  const level = before.xp === null ? null : levelInfo(before.xp + gained);
  const leveledUp = level !== null && level.level > levelInfo(before.xp ?? 0).level;
  const gap = Math.round(before.best) - wpm;
  const [tab, setTab] = useState<'speed' | 'keys'>('speed');
  const fixed = replay ? Math.max(0, wrongStrokes(replay.text, replay.keys) - metrics.mistakes) : 0;
  const missed = replay ? missedFrom(replay.text, replay.keys) : null;
  const missedCount = new Set([...weakKeys.map((stat) => stat.key.toLowerCase()), ...(missed?.keys ?? [])]).size;

  const retry = <button key="retry" className={passed ? 'secondary-button' : 'primary-button'} onClick={onRetry}><RotateCcw size={15} /> Try again</button>;
  const next = <button key="next" className={passed ? 'primary-button' : 'secondary-button'} onClick={onNext}>{nextLabel} <ArrowRight size={15} /></button>;

  const keyHelp = (
    <>
      {!nothingTyped && weakKeys.length > 0 && (
        <ul className="rr-keys" aria-label="Keys to work on">
          {weakKeys.map((stat) => {
            const hint = getKeyHint(stat.key);
            return (
              <li key={stat.key}>
                <kbd>{stat.key.toUpperCase()}</kbd>
                <span><strong>Missed {stat.mistakes} of {stat.attempts}</strong>{hint && <small>{hint.hand} {hint.finger}</small>}</span>
              </li>
            );
          })}
        </ul>
      )}
      {replay && <WeakKeyDrill key={replay.playedAt} replay={replay} />}
      {drill && drill.id !== lesson?.id && (
        <button className="run-results-drill" onClick={() => onSelectLesson(drill.id)}>
          Practise {weakKeys[0].key.toUpperCase()} in lesson {drill.number}: {drill.title} <ArrowRight size={14} />
        </button>
      )}
    </>
  );

  return (
    <section className={`run-results ${isRecord ? 'run-results-record' : ''}`} aria-live="polite">
      {passed && <Confetti pieces={isRecord || leveledUp ? 110 : 45} />}

      <div className="rr">
        <header className="rr-top">
          <div className="run-score-wpm"><strong>{shownWpm}</strong><span>WPM</span></div>
          <dl className="rr-stats">
            <div><dt>Accuracy</dt><dd>{shownAccuracy}%</dd></div>
            <div><dt>Mistakes</dt><dd>{metrics.mistakes}{fixed > 0 && <small>+{fixed} fixed</small>}</dd></div>
            <div><dt>Time</dt><dd>{seconds}s</dd></div>
          </dl>
          <div className="rr-verdict">
            {(isRecord || isFirst) && (
              <span className="run-badge"><Trophy size={13} /> {isRecord ? 'New personal best!' : 'First record set!'}</span>
            )}
            <h2>{headline}</h2>
            {!nothingTyped && before.best > 0 && (
              <p className="run-compare">
                {isRecord ? <><TrendingUp size={13} /> {wpm - Math.round(before.best)} WPM over your old best of {Math.round(before.best)}</>
                  : gap > 0 ? <><strong>{gap} WPM</strong> from your best of {Math.round(before.best)}</>
                    : <>You matched your best of {Math.round(before.best)}</>}
              </p>
            )}
            {!passed && !nothingTyped && <p>Aim for {PASSING_ACCURACY}% accuracy before going faster.</p>}
          </div>
        </header>

        <div className="run-results-actions">
          {passed ? [next, retry] : [retry, next]}
          {onShare && <button className="secondary-button run-results-share" onClick={onShare}><Swords size={15} /> Challenge a friend</button>}
        </div>

        {level && earnedXp !== null && (
          <div className="run-xp">
            <span className="run-xp-level">Level {level.level} <b className="run-xp-gain"><Sparkles size={12} /> +{earnedXp} XP</b></span>
            <span className={leveledUp ? 'run-xp-level run-xp-up' : 'run-xp-level'}>{leveledUp ? `Level up! You’re level ${level.level}` : `${level.toNext} XP to level ${level.level + 1}`}</span>
            <span className="run-xp-bar"><span style={{ width: `${level.fraction * 100}%`, ['--from' as string]: `${leveledUp ? 0 : levelInfo(before.xp ?? 0).fraction * 100}%` }} /></span>
          </div>
        )}

        {replay ? (
          <div className="rr-detail">
            {missedCount > 0 && (
              <div className="rr-tabs" role="group" aria-label="Result details">
                <button type="button" aria-pressed={tab === 'speed'} onClick={() => setTab('speed')}>Speed and replay</button>
                <button type="button" aria-pressed={tab === 'keys'} onClick={() => setTab('keys')}>Missed keys <span>{missedCount}</span></button>
              </div>
            )}
            {/* Both stay mounted, so a half-typed practice survives a look at the graph. */}
            <div hidden={tab !== 'speed'}><RunReplay replay={replay} /></div>
            {missedCount > 0 && <div className="rr-panel" hidden={tab !== 'keys'}>{keyHelp}</div>}
          </div>
        ) : keyHelp}

        <p className="run-results-foot">
          {signedIn ? saveMessage : <><Link to="/signup">Create an account</Link> to save your results, set records and level up.</>}
        </p>
      </div>
    </section>
  );
}
