import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Award, Check, RotateCcw, Swords, TrendingUp, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import Confetti from '../../components/Confetti';
import SpeedDial from '../../components/SpeedDial';
import { recommendLessonForKey, type KeyStat } from '../../lib/keyStats';
import type { TypingMetrics } from '../../lib/metrics';
import { reducedMotion } from '../../lib/motionPreference';
import { levelInfo, nextSpeedMilestone } from '../../lib/progress';
import { consistency, perSecond, type Replay } from '../../lib/replay';
import RunReplay from '../speed-test/RunReplay';
import WeakKeyDrill from './WeakKeyDrill';
import { missedFrom, wrongStrokes } from './drill';
import { getKeyHint } from './fingers';
import { lessons, type Lesson } from './lessons';
import { getResultHeadline, getWeakKeys, PASSING_ACCURACY } from './results';
import { t, tx } from '../../lib/i18n';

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
  /** Speed tests only: opens the share dialog. Gets how many WPM this run beat the old record by, or 0. */
  onShare?: (recordGain: number) => void;
  /** The length of a test that has a leaderboard. */
  rankedSeconds?: number;
  /** Speed tests only: how the run was typed, for the replay and the missed-key practice. */
  replay?: Replay | null;
  /** Offered once a run good enough for a certificate has been saved. Returns what went wrong. */
  onCertificate?: () => Promise<string>;
}

/** Long enough for the speed to finish counting up before the share dialog covers it. */
const RECORD_SHARE_DELAY_MS = 1800;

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

/** Takes over the typing box when a run ends. */
export default function LessonResults({ lesson, metrics, keyStats, earnedXp, timeNote, goalReached, saveMessage, signedIn, onRetry, onNext, onSelectLesson, onShare, seconds, testName, timed = false, previousBest, lastWpm, totalXp, rankedSeconds, replay, onCertificate }: LessonResultsProps) {
  const [before] = useState(() => ({ best: previousBest, last: lastWpm, xp: totalXp }));
  const weakKeys = getWeakKeys(keyStats);
  const nothingTyped = metrics.typedCharacters === 0;
  const passed = !nothingTyped && metrics.accuracy >= PASSING_ACCURACY;
  const drill = weakKeys[0] ? recommendLessonForKey(weakKeys[0].key, lessons) : undefined;
  const nextLabel = !lesson ? t('New test') : lesson.number === lessons.length ? t('Back to lesson 1') : t('Next lesson');
  const headline = nothingTyped ? t('No keys typed') : getResultHeadline(metrics.accuracy, lesson ? 'lesson' : 'test');

  const wpm = Math.round(metrics.wpm);
  const shownWpm = useCountUp(wpm);
  const isRecord = passed && before.best > 0 && wpm > Math.round(before.best);
  const recordGain = isRecord ? wpm - Math.round(before.best) : 0;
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

  // A new record offers itself to be shared, once, unless the player has already moved on to something else.
  const offered = useRef(false);
  const share = () => { offered.current = true; onShare?.(recordGain); };
  const offer = useRef(share);
  offer.current = share;
  const offersShare = isRecord && Boolean(onShare);
  useEffect(() => {
    if (!offersShare) return;
    const timer = window.setTimeout(() => {
      if (!offered.current && !drilling && !document.querySelector('[role="dialog"], details[open]')) offer.current();
    }, RECORD_SHARE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [offersShare, drilling]);

  const retry = <button key="retry" className={passed ? 'secondary-button' : 'primary-button'} onClick={onRetry}><RotateCcw size={15} /> {tx('Try again {0}', <kbd>{t('Esc')}</kbd>)}</button>;
  const next = <button key="next" className={passed ? 'primary-button' : 'secondary-button'} onClick={onNext}>{nextLabel} <kbd>{t('Tab')}</kbd></button>;

  const keysRow = !nothingTyped && (missedKeys.length > 0 || Boolean(missed?.words.length)) && (
    <div className="rr-keys">
      <span>{missedKeys.length > 0 ? t('Missed keys') : t('Missed spaces')}</span>
      {missedKeys.map((key) => {
        const hint = getKeyHint(key);
        return <kbd key={key} title={hint ? t(hint.hand ? `${hint.hand} ${hint.finger}` : hint.finger) : undefined}>{key.toUpperCase()}</kbd>;
      })}
      {missed
        ? <button type="button" aria-expanded={drilling} onClick={() => setDrilling(!drilling)}>{drilling ? t('Close practice') : <>{t('Practise them')} <ArrowRight size={15} aria-hidden="true" /></>}</button>
        : drill && drill.id !== lesson?.id && <button type="button" onClick={() => onSelectLesson(drill.id)}>{t('Practise {0} in lesson {1}', weakKeys[0].key.toUpperCase(), drill.number)} <ArrowRight size={15} aria-hidden="true" /></button>}
    </div>
  );

  const xpRow = level && earnedXp !== null && (
    <div className="run-xp">
      <span className="run-xp-level">{tx('Level {0} {1}', level.level, <b className="run-xp-gain">{t('+{0} XP', earnedXp)}</b>)}</span>
      <span className={leveledUp ? 'run-xp-level run-xp-up' : 'run-xp-level'}>{leveledUp ? t('Level up! You’re level {0}', level.level) : t('{0} XP to level {1}', level.toNext, level.level + 1)}</span>
      <span className="run-xp-bar"><span style={{ width: `${level.fraction * 100}%`, ['--from' as string]: `${leveledUp ? 0 : levelInfo(before.xp ?? 0).fraction * 100}%` }} /></span>
    </div>
  );

  return (
    <section className={`run-results ${isRecord ? 'run-results-record' : ''}`} aria-live="polite">
      {passed && <Confetti pieces={isRecord || leveledUp ? 110 : 45} />}

      <div className="rr">
        <div className="rr-hero">
          <dl className="rr-stats">
            <div><dt>{t('Accuracy')}</dt><dd>{Math.round(metrics.accuracy)}%</dd></div>
            {steadiness !== null
              ? <div title={t('How even your speed was from second to second')}><dt>{t('Consistency')}</dt><dd>{steadiness}%</dd></div>
              : <div><dt>{t('Time')}</dt><dd>{t('{0}s', seconds)}</dd></div>}
          </dl>
          <SpeedDial value={shownWpm} wpm={wpm} best={before.best} max={dialMax} caption={testName} />
          <dl className="rr-stats">
            <div><dt>{t('Mistakes')}</dt><dd>{metrics.mistakes}{fixed > 0 && <small>{t('{0} fixed', fixed)}</small>}</dd></div>
            {steadiness !== null && !timed
              ? <div><dt>{t('Time')}</dt><dd>{t('{0}s', seconds)}</dd></div>
              : <div><dt>{t('Characters')}</dt><dd>{metrics.typedCharacters}</dd></div>}
          </dl>
        </div>

        <div className="rr-verdict">
          {(isRecord || isFirst) && (
            <span className="run-badge"><Trophy size={13} /> {isRecord ? t('New personal best!') : t('First record set!')}</span>
          )}
          <h2>{headline}</h2>
          {/* Only ever good news: a slower run is not pointed out. */}
          {isRecord ? <p><TrendingUp size={14} aria-hidden="true" /> {tx('{0} over your old best', <b>{t('{0} WPM', recordGain)}</b>)}</p>
            : passed && before.last > 0 && wpm > Math.round(before.last) ? <p>{tx('{0} than last time', <b>{t('{0} WPM faster', wpm - Math.round(before.last))}</b>)}</p>
              : !passed && !nothingTyped && <p>{t('Aim for {0}% accuracy before going faster.', PASSING_ACCURACY)}</p>}
          {/* Its line is kept free while the run is being saved, so nothing below it moves. */}
          {!nothingTyped && <p className="rr-time">{goalReached && <Check size={16} aria-hidden="true" />}{goalReached ? <b>{timeNote}</b> : timeNote}</p>}
          {worthKeeping && <p className="rr-keep"><Link to="/signup" state={rankedSeconds ? { next: '/leaderboard', seconds: rankedSeconds } : undefined}>{t('Save your {0} WPM {1}', wpm, rankedSeconds ? t('and see your rank') : t('for good'))} <ArrowRight size={15} aria-hidden="true" /></Link></p>}
        </div>

        <div className="run-results-actions">
          {passed ? [next, retry] : [retry, next]}
          {onShare && <button className="secondary-button run-results-share" onClick={share}><Swords size={15} /> {t('Challenge a friend')}</button>}
        </div>

        {replay ? <div className="rr-detail"><RunReplay replay={replay} side={<>{keysRow}{xpRow}</>} /></div>
          : (keysRow || xpRow) && <div className="rr-detail rr-detail-plain">{keysRow}{xpRow}</div>}
        {drilling && missed && <WeakKeyDrill missed={missed} onClose={() => setDrilling(false)} />}

        <p className="run-results-foot">
          {signedIn ? saveMessage : !nothingTyped && t('Saved on this device.')}
          {onCertificate && (certificateNote || <button type="button" className="rr-certificate" onClick={() => { setCertificateNote(t('Making your certificate…')); void onCertificate().then(setCertificateNote); }}><Award size={15} aria-hidden="true" /> {t('Get your certificate')}</button>)}
        </p>
      </div>
    </section>
  );
}
