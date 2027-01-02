import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { wordFor } from '../../lib/format';
import LessonSettings from '../lessons/LessonSettings';
import { lessons, stageName, stages } from '../lessons/lessons';
import type { Practice } from './usePractice';
import { t, tx } from '../../lib/i18n';

const TEST_KINDS = { time: t('Race the clock'), words: t('Finish a set number of words'), quote: t('Type real sentences') };

/** The stage a lesson belongs to, with one segment per lesson in it. */
function LessonPlace({ practice: { lesson, lessonProgress } }: { practice: Practice }) {
  const stageLessons = lessons.filter((item) => item.group === lesson.group);
  const place = stageLessons.indexOf(lesson) + 1;
  return (
    <p className="eyebrow ln-eyebrow">
      <span>{t('Stage {0} · {1}', stages.indexOf(lesson.group) + 1, stageName(lesson.group))}</span>
      {/* finished, current, still to come */}
      <span className="ln-steps" role="img" aria-label={t('Lesson {0} of {1} in this stage', place, stageLessons.length)}>
        {stageLessons.map((item) => <i key={item.id} title={t(item.title)} className={item.id === lesson.id ? 'ln-step-now' : lessonProgress.done.has(item.id) ? 'ln-step-done' : ''} />)}
      </span>
      <span>{t('Lesson {0} of {1}', place, stageLessons.length)}</span>
    </p>
  );
}

/** While a lesson is being typed: how much is left, and a way to start over. */
function LessonNow({ practice }: { practice: Practice }) {
  const { settings: { lessonMode, lessonWords }, remainingSeconds, wordsDone, input, text } = practice;
  return (
    <div className="ln-tools ln-now">
      <p>
        {lessonMode === 'time' ? <>{tx('{0} {1} left', <b>{remainingSeconds}</b>, wordFor(remainingSeconds, 'second'))}</>
          : lessonMode === 'words' ? <>{tx('{0} of {1} words', <b>{wordsDone}</b>, lessonWords)}</>
            : <>{tx('{0}% done', <b>{Math.floor(input.length / text.length * 100)}</b>)}</>}
      </p>
      <button type="button" className="ln-icon" onClick={() => practice.reset()} aria-label={t('Restart lesson')} title={t('Restart lesson')}><RotateCcw size={16} /></button>
    </div>
  );
}

/** Between runs: how to practise, and the lessons on either side. */
function LessonTools({ practice }: { practice: Practice }) {
  const { lesson, settings, change, startNewLessonText, selectLesson } = practice;
  const before = lessons[lesson.number - 2];
  const after = lessons[lesson.number];
  return (
    <div className="ln-tools">
      <LessonSettings settings={settings} onChange={change} onNewText={startNewLessonText} />
      <div className="ln-nav" role="group" aria-label={t('Lesson')}>
        {before && <button type="button" className="ln-icon" aria-label={t('Previous lesson')} title={t('Previous: {0}', t(before.title))} onClick={() => selectLesson(before.id)}><ArrowLeft size={16} /></button>}
        {after && <button type="button" title={t('Next: {0}', t(after.title))} onClick={() => selectLesson(after.id)}>{t('Next lesson')} <ArrowRight size={16} /></button>}
      </div>
    </div>
  );
}

/** The title over the typing area. */
export default function PracticeHeading({ practice }: { practice: Practice }) {
  const { isTest, isLearning, settings, lesson, hasStarted, isComplete } = practice;
  return (
    <section className={`practice-heading ${isTest ? 'practice-heading-modes' : ''}`}>
      <div>
        {isTest ? <p className="eyebrow"><span className="eyebrow-bar" /> {TEST_KINDS[settings.mode]}</p> : <LessonPlace practice={practice} />}
        <h1>{isTest ? t('Speed test') : t(lesson.title)}</h1>
      </div>
      {isLearning && (hasStarted && !isComplete ? <LessonNow practice={practice} /> : <LessonTools practice={practice} />)}
    </section>
  );
}
