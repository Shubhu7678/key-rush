import { Link } from 'react-router-dom';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { getKeyHint } from './fingers';
import { recommendLessonForKey, type KeyStat } from './keyStats';
import { lessons, type Lesson } from './lessons';
import type { TypingMetrics } from './metrics';
import { PASSING_ACCURACY, getResultHeadline, getWeakKeys } from './results';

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
}

/** Shown inside the typing box when a run ends. Speed, accuracy and time stay in the box header. */
export default function LessonResults({ lesson, metrics, keyStats, earnedXp, saveMessage, signedIn, onRetry, onNext, onSelectLesson }: LessonResultsProps) {
  const weakKeys = getWeakKeys(keyStats);
  const nothingTyped = metrics.typedCharacters === 0;
  const passed = !nothingTyped && metrics.accuracy >= PASSING_ACCURACY;
  const drill = weakKeys[0] ? recommendLessonForKey(weakKeys[0].key, lessons) : undefined;
  const nextLabel = !lesson ? 'New test' : lesson.number === lessons.length ? 'Back to lesson 1' : 'Next lesson';
  const headline = nothingTyped ? 'No keys typed' : getResultHeadline(metrics.accuracy, lesson ? 'lesson' : 'test');

  return (
    <section className="run-results" aria-live="polite">
      <h2>{headline}</h2>

      {!nothingTyped && (weakKeys.length ? (
        <ul aria-label="Keys to work on">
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
      ) : <p>Every key was right. Keep that rhythm.</p>)}

      {!passed && !nothingTyped && <p>Aim for {PASSING_ACCURACY}% accuracy before going faster.</p>}
      <div className="run-results-actions">
        <button className={passed ? 'secondary-button' : 'primary-button'} onClick={onRetry}><RotateCcw size={15} /> Try again</button>
        <button className={passed ? 'primary-button' : 'secondary-button'} onClick={onNext}>{nextLabel} <ArrowRight size={15} /></button>
      </div>
      {drill && drill.id !== lesson?.id && (
        <button className="run-results-drill" onClick={() => onSelectLesson(drill.id)}>
          Practise {weakKeys[0].key.toUpperCase()} in lesson {drill.number}: {drill.title} <ArrowRight size={14} />
        </button>
      )}
      <p className="run-results-foot">
        {signedIn ? <>{saveMessage}{earnedXp !== null && ` +${earnedXp} XP`}</> : <><Link to="/signup">Create an account</Link> to save your results.</>}
      </p>
    </section>
  );
}
