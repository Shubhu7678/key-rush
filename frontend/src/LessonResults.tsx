import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, Check, RotateCcw, Swords, TrendingUp, Trophy } from 'lucide-react';
import { missedFrom, wrongStrokes } from './drill';
import { getKeyHint } from './fingers';
import { recommendLessonForKey, type KeyStat } from './keyStats';
import { lessons, type Lesson } from './lessons';
import type { TypingMetrics } from './metrics';
import { levelInfo, nextSpeedMilestone } from './progress';
import { consistency, perSecond, type Replay } from './replay';
import { PASSING_ACCURACY, getResultHeadline, getWeakKeys } from './results';
import RunReplay from './RunReplay';
import SpeedDial from './SpeedDial';
import WeakKeyDrill from './WeakKeyDrill';

interface LessonResultsProps {
  /** null for a speed test, which belongs to no lesson */
  lesson: Lesson | null;
  metrics: TypingMetrics;
  keyStats: KeyStat[];
  earnedXp: number | null;
  /** What today's typing time still needs, or ''. */
  timeNote: string;
  /** This run is the one that reached today's typing goal. */
  goalReached: boolean;
  saveMessage: string;
  signedIn: boolean;
  onRetry: () => void;
  onNext: () => void;
  onSelectLesson: (lessonId: string) => void;
  seconds: number;
  /** Speed tests only: which test this was, such as "15 seconds · Easy". */
  testName?: string;
  /** The run ended on the clock, so its length says nothing new. */
  timed?: boolean;
  /** The player's record before this run, for this same test or lesson. 0 when there is none. */
  previousBest: number;
  /** The run before this one of the same test or lesson. 0 when there is none. */
  lastWpm: number;
  /** XP before this run; null for guests. */
  totalXp: number | null;
  /** Speed tests only: opens the share / challenge dialog. */
  onShare?: () => void;
  /** The length of a test that has a leaderboard. */
  rankedSeconds?: number;
  /** Speed tests only: how the run was typed, for the replay and the missed-key practice. */
  replay?: Replay | null;
  /** Offered once a run good enough for a certificate has been saved. Returns what went wrong. */
  onCertificate?: () => Promise<string>;
}

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from 0 up to the result, fast at first and settling at the end. */
function useCountUp(target: number, duration = 1100) {
  const [value, setValue] = useState(() => (reducedMotion() ? target : 0));
  useEffect(() => {
    if (reducedMotion()) { setValue(target); return; }
    let frame = 0;
    const startedAt = performance.now();
    const step = (time: number) => {
      const share = Math.max(0, Math.min(1, (time - startedAt) / duration));
      setValue(target * (1 - (1 - share) ** 3));
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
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
export default function LessonResults({ lesson, metrics, keyStats, earnedXp, timeNote, goalReached, saveMessage, signedIn, onRetry, onNext, onSelectLesson, onShare, seconds, testName, timed = false, previousBest, lastWpm, totalXp, rankedSeconds, replay, onCertificate }: LessonResultsProps) {
  const [before] = useState(() => ({ best: previousBest, last: lastWpm, xp: totalXp }));
  const weakKeys = getWeakKeys(keyStats);
  const nothingTyped = metrics.typedCharacters === 0;
  const passed = !nothingTyped && metrics.accuracy >= PASSING_ACCURACY;
  const drill = weakKeys[0] ? recommendLessonForKey(weakKeys[0].key, lessons) : undefined;
  const nextLabel = !lesson ? 'New test' : lesson.number === lessons.length ? 'Back to lesson 1' : 'Next lesson';
  const headline = nothingTyped ? 'No keys typed' : getResultHeadline(metrics.accuracy, lesson ? 'lesson' : 'test');

  const wpm = Math.round(metrics.wpm);
  const shownWpm = useCountUp(wpm);
  const isRecord = passed && before.best > 0 && wpm > Math.round(before.best);
  const isFirst = passed && before.xp !== null && before.best === 0;
  // Guests are asked once there is something new to keep, not after every run.
  const worthKeeping = !signedIn && passed && (isRecord || (before.best === 0 && before.last === 0));
  const gained = earnedXp ?? 0;
  const level = before.xp === null ? null : levelInfo(before.xp + gained);
  const leveledUp = level !== null && level.level > levelInfo(before.xp ?? 0).level;
  const steadiness = replay ? consistency(perSecond(replay)) : null;
  const fixed = replay ? Math.max(0, wrongStrokes(replay.text, replay.keys) - metrics.mistakes) : 0;
  const missed = useMemo(() => (replay ? missedFrom(replay.text, replay.keys) : null), [replay]);
  // A test knows every slip, the fixed ones too; a lesson knows only what was left wrong.
  const missedKeys = missed ? missed.keys : weakKeys.map((stat) => stat.key.toLowerCase());
  // The dial ends at the next speed worth reaching. When the best is nearly there already, it ends one
  // step later, so there is always some of it left to fill.
  const top = Math.max(before.best, wpm);
  const near = nextSpeedMilestone(top);
  const dialMax = top / near > 0.93 ? nextSpeedMilestone(near) : near;
  const [drilling, setDrilling] = useState(false);
  const [certificateNote, setCertificateNote] = useState('');

  const retry = <button key="retry" className={passed ? 'secondary-button' : 'primary-button'} onClick={onRetry}><RotateCcw size={15} /> Try again <kbd>Esc</kbd></button>;
  const next = <button key="next" className={passed ? 'primary-button' : 'secondary-button'} onClick={onNext}>{nextLabel} <kbd>Tab</kbd></button>;

  const keysRow = !nothingTyped && (missedKeys.length > 0 || Boolean(missed?.words.length)) && (
    <div className="rr-keys">
      <span>{missedKeys.length > 0 ? 'Missed keys' : 'Missed spaces'}</span>
      {missedKeys.map((key) => {
        const hint = getKeyHint(key);
        return <kbd key={key} title={hint ? `${hint.hand} ${hint.finger}` : undefined}>{key.toUpperCase()}</kbd>;
      })}
      {missed
        ? <button type="button" aria-expanded={drilling} onClick={() => setDrilling(!drilling)}>{drilling ? 'Close practice' : <>Practise them <ArrowRight size={15} aria-hidden="true" /></>}</button>
        : drill && drill.id !== lesson?.id && <button type="button" onClick={() => onSelectLesson(drill.id)}>Practise {weakKeys[0].key.toUpperCase()} in lesson {drill.number} <ArrowRight size={15} aria-hidden="true" /></button>}
    </div>
  );

  const xpRow = level && earnedXp !== null && (
    <div className="run-xp">
      <span className="run-xp-level">Level {level.level} <b className="run-xp-gain">+{earnedXp} XP</b></span>
      <span className={leveledUp ? 'run-xp-level run-xp-up' : 'run-xp-level'}>{leveledUp ? `Level up! You’re level ${level.level}` : `${level.toNext} XP to level ${level.level + 1}`}</span>
      <span className="run-xp-bar"><span style={{ width: `${level.fraction * 100}%`, ['--from' as string]: `${leveledUp ? 0 : levelInfo(before.xp ?? 0).fraction * 100}%` }} /></span>
    </div>
  );

  return (
    <section className={`run-results ${isRecord ? 'run-results-record' : ''}`} aria-live="polite">
      {passed && <Confetti pieces={isRecord || leveledUp ? 110 : 45} />}

      <div className="rr">
        <div className="rr-hero">
          <dl className="rr-stats">
            <div><dt>Accuracy</dt><dd>{Math.round(metrics.accuracy)}%</dd></div>
            {steadiness !== null
              ? <div title="How even your speed was from second to second"><dt>Consistency</dt><dd>{steadiness}%</dd></div>
              : <div><dt>Time</dt><dd>{seconds}s</dd></div>}
          </dl>
          <SpeedDial value={shownWpm} wpm={wpm} best={before.best} max={dialMax} caption={testName} />
          <dl className="rr-stats">
            <div><dt>Mistakes</dt><dd>{metrics.mistakes}{fixed > 0 && <small>{fixed} fixed</small>}</dd></div>
            {steadiness !== null && !timed
              ? <div><dt>Time</dt><dd>{seconds}s</dd></div>
              : <div><dt>Characters</dt><dd>{metrics.typedCharacters}</dd></div>}
          </dl>
        </div>

        <div className="rr-verdict">
          {(isRecord || isFirst) && (
            <span className="run-badge"><Trophy size={13} /> {isRecord ? 'New personal best!' : 'First record set!'}</span>
          )}
          <h2>{headline}</h2>
          {/* Only ever good news: a slower run is not pointed out. */}
          {isRecord ? <p><TrendingUp size={14} aria-hidden="true" /> <b>{wpm - Math.round(before.best)} WPM</b> over your old best</p>
            : passed && before.last > 0 && wpm > Math.round(before.last) ? <p><b>{wpm - Math.round(before.last)} WPM faster</b> than last time</p>
              : !passed && !nothingTyped && <p>Aim for {PASSING_ACCURACY}% accuracy before going faster.</p>}
          {/* Its line is kept free while the run is being saved, so nothing below it moves. */}
          {!nothingTyped && <p className="rr-time">{goalReached && <Check size={16} aria-hidden="true" />}{goalReached ? <b>{timeNote}</b> : timeNote}</p>}
          {worthKeeping && <p className="rr-keep"><Link to="/signup" state={rankedSeconds ? { next: '/leaderboard', seconds: rankedSeconds } : undefined}>Save your {wpm} WPM {rankedSeconds ? 'and see your rank' : 'for good'} <ArrowRight size={15} aria-hidden="true" /></Link></p>}
        </div>

        <div className="run-results-actions">
          {passed ? [next, retry] : [retry, next]}
          {onShare && <button className="secondary-button run-results-share" onClick={onShare}><Swords size={15} /> Challenge a friend</button>}
        </div>

        {replay ? <div className="rr-detail"><RunReplay replay={replay} side={<>{keysRow}{xpRow}</>} /></div>
          : (keysRow || xpRow) && <div className="rr-detail rr-detail-plain">{keysRow}{xpRow}</div>}
        {drilling && missed && <WeakKeyDrill missed={missed} onClose={() => setDrilling(false)} />}

        <p className="run-results-foot">
          {signedIn ? saveMessage : !nothingTyped && 'Saved on this device.'}
          {onCertificate && (certificateNote || <button type="button" className="rr-certificate" onClick={() => { setCertificateNote('Making your certificate…'); void onCertificate().then(setCertificateNote); }}><Award size={15} aria-hidden="true" /> Get your certificate</button>)}
        </p>
      </div>
    </section>
  );
}
