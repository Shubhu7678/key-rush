import { Check, Play } from 'lucide-react';
import type { Practice } from '../practice/usePractice';
import { lessons, stageName, stages } from './lessons';

/** Every stage with its lessons; one stage is open at a time. */
export default function LessonPath({ practice }: { practice: Practice }) {
  const { lesson, openStage, setOpenStage, selectLesson, lessonProgress: { done, bests, next } } = practice;
  return (
    <div className="lesson-nav np-stages">
      {stages.map((stage) => {
        const stageLessons = lessons.filter((item) => item.group === stage);
        const finished = stageLessons.filter((item) => done.has(item.id)).length;
        const isDone = finished === stageLessons.length;
        const isOpen = (openStage ?? lesson.group) === stage;
        return (
          <section className={`np-stage ${isDone || lesson.group === stage ? 'np-stage-lit' : ''}`} key={stage}>
            <button type="button" className="np-row" aria-expanded={isOpen} onClick={() => setOpenStage(isOpen ? '' : stage)}>
              <span>{stageName(stage)}</span>
              <small>{isDone ? 'Done' : `${finished} of ${stageLessons.length}`}</small>
              {/* one segment per lesson: finished, next, still to come */}
              <span className="np-bars" aria-hidden="true">
                {stageLessons.map((item) => <i key={item.id} className={done.has(item.id) ? 'np-bar-done' : item === next ? 'np-bar-next' : ''} />)}
              </span>
            </button>
            {isOpen && <div className="np-lessons">
              {stageLessons.map((item) => {
                const best = bests.get(item.id);
                const isCurrent = lesson.id === item.id;
                return (
                  <button type="button" className={`np-lesson ${isCurrent ? 'np-lesson-active' : ''}`} key={item.id} onClick={() => selectLesson(item.id)} aria-current={isCurrent ? 'page' : undefined}>
                    <span>{item.title}</span>
                    {/* a finished lesson shows its best speed, or a tick when there is none */}
                    {best ? <small title="Finished. Your best speed">{Math.round(best)} wpm</small>
                      : done.has(item.id) ? <Check size={14} strokeWidth={2.5} aria-label="Completed" />
                        : item === next && <Play size={11} fill="currentColor" aria-label="Next lesson" />}
                  </button>
                );
              })}
            </div>}
          </section>
        );
      })}
    </div>
  );
}
