import type { UserStats } from '../../api';
import { lessons } from './lessons';

/** Which lessons are finished, the best speed in each, and the one to do next. */
export function readLessonProgress(stats: UserStats | null) {
  const finished = stats?.lessonProgress ?? [];
  const done = new Set(finished.map(({ lessonId }) => lessonId));
  return {
    done,
    bests: new Map(finished.map(({ lessonId, bestWpm }) => [lessonId, bestWpm])),
    next: lessons.find((item) => !done.has(item.id)) ?? lessons[lessons.length - 1],
  };
}
