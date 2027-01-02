import { useEffect, useMemo, useState } from 'react';
import { buildPracticeText } from '../../text/practiceText';
import { advanceDeck, createSentenceDeck, saveSentenceDeck, sentencesFor } from '../../text/sentences';
import { buildLessonPracticeText, type Lesson } from '../lessons/lessons';
import { wordGoal, type PracticeSettings } from './settings';

interface PracticeTextOptions {
  isTest: boolean;
  settings: PracticeSettings;
  lesson: Lesson;
  /** How much of the text has been typed, once a run is under way. */
  typed: number;
  started: boolean;
  isComplete: boolean;
}

/** The text on screen: sentences dealt from a deck for the speed test, or the text of a lesson. */
export function usePracticeText({ isTest, settings, lesson, typed, started, isComplete }: PracticeTextOptions) {
  const { mode, lessonMode, lessonWords, difficulty, seconds, quoteLength, punctuation, numbers } = settings;
  const [deck, setDeck] = useState(createSentenceDeck);
  const [lessonText, setLessonText] = useState(() => buildLessonPracticeText(lesson));
  const wordCount = wordGoal(settings);
  const deckLength = mode === 'quote' ? quoteLength : undefined;
  const isEasy = difficulty === 'easy';

  const text = useMemo(() => {
    if (isTest) {
      return buildPracticeText({
        sentences: sentencesFor(deck, deckLength, isEasy),
        difficulty, mode, timeLimitSeconds: seconds, wordCount, quoteLength, includePunctuation: punctuation, includeNumbers: numbers,
      });
    }
    return lessonMode === 'words' ? buildLessonPracticeText(lesson, lessonText, lessonWords) : lessonText;
  }, [isTest, deck, lessonText, lesson, lessonMode, lessonWords, difficulty, mode, seconds, wordCount, quoteLength, punctuation, numbers]);

  // Saved as it is typed, in coarse steps, so that leaving mid-run or on the result screen still
  // counts those sentences as seen. The deck on screen only moves on for the next test.
  const typedSteps = isTest && started ? Math.ceil(typed / 40) : 0;
  useEffect(() => {
    saveSentenceDeck(typedSteps ? advanceDeck(deck, typedSteps * 40, deckLength, isEasy) : deck);
  }, [deck, typedSteps, isComplete, deckLength, difficulty]);

  return {
    text,
    sentence: sentencesFor(deck, deckLength, isEasy)[0],
    dealSentences: () => setDeck((current) => advanceDeck(current, typed, deckLength, isEasy)),
    /** Another text for a lesson. Without `previous` it may be the one on screen. */
    dealLesson: (next: Lesson, previous?: string) => setLessonText(buildLessonPracticeText(next, previous)),
  };
}
