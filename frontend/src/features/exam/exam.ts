import { examParagraphs } from './examTexts';
import { t } from '../../lib/i18n';

export interface Exam {
  /** Also the lesson id its runs are saved under. */
  id: 'exam-ssc' | 'exam-rrb' | 'exam-dest';
  name: string;
  about: string;
  minutes: 10 | 15;
  /** What has to be typed in that time: a speed, or a number of key presses. */
  wpm?: number;
  presses?: number;
  backspace: boolean;
}

/** Times and speeds as in the official notices for the English tests. The mistake limit differs by post and category, so the player sets it. */
export const EXAMS: Exam[] = [
  { id: 'exam-ssc', name: t('SSC CHSL typing test'), about: t('10 minutes at 35 wpm'), minutes: 10, wpm: 35, backspace: true },
  { id: 'exam-rrb', name: t('RRB NTPC typing test'), about: t('10 minutes at 30 wpm'), minutes: 10, wpm: 30, backspace: false },
  { id: 'exam-dest', name: t('SSC data entry test'), about: t('2,000 key presses in 15 minutes'), minutes: 15, presses: 2000, backspace: true },
];
export const TRY_MINUTES = 2;
export const LIMITS = [5, 7, 10, 20] as const;

export const pressesNeeded = (exam: Exam, minutes: number) => Math.round((exam.presses ? exam.presses / exam.minutes : exam.wpm! * 5) * minutes);

/** Enough paragraphs, in a new order each time, for a very fast typist. A test counted in key presses ends soon after them. */
export function examPassage(exam: Exam, minutes: number, random = Math.random) {
  const order = examParagraphs.map((text) => ({ text, at: random() })).sort((left, right) => left.at - right.at).map((item) => item.text);
  if (!exam.presses) return order.join('\n\n');
  const sentences = order.map((text) => text.match(/[^.]+\.\s*/g)!.map((sentence) => sentence.trim()));
  const needed = pressesNeeded(exam, minutes) * 1.02;
  const paragraphs: string[] = [];
  let length = 0;
  for (const paragraph of sentences) {
    const taken: string[] = [];
    for (const sentence of paragraph) {
      if (length >= needed) break;
      taken.push(sentence);
      length += sentence.length + 1;
    }
    if (taken.length) paragraphs.push(taken.join(' '));
  }
  return paragraphs.join('\n\n');
}

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);

export interface ExamScore {
  /** Everything typed, spaces too. */
  presses: number;
  words: number;
  /** Words that are wrong, left out or extra. */
  mistakes: number;
  errorPercent: number;
  /** Speed of everything typed, and of the correct words only. */
  grossWpm: number;
  netWpm: number;
  slips: Array<{ wanted: string; typed: string }>;
}

/**
 * Compares word by word and finds the best match, so one word left out is one mistake and not a page of them.
 * The passage may go on after the last typed word: time ran out there.
 */
export function scoreExam(passage: string, typedText: string, minutes: number, timeUp: boolean): ExamScore {
  const wanted = wordsOf(passage);
  const typed = wordsOf(typedText);
  // The word being typed when the clock stopped is not a mistake.
  const cut = timeUp && typed.length > 0 && !/\s$/.test(typedText) ? typed.pop()! : '';
  const rows = typed.length;
  const columns = Math.min(wanted.length, rows + 60 + Math.ceil(rows * 0.3));
  const width = columns + 1;
  const cost = new Uint16Array((rows + 1) * width);
  for (let column = 0; column <= columns; column += 1) cost[column] = column;
  for (let row = 1; row <= rows; row += 1) {
    cost[row * width] = row;
    for (let column = 1; column <= columns; column += 1) {
      const at = row * width + column;
      cost[at] = Math.min(cost[at - width - 1] + (typed[row - 1] === wanted[column - 1] ? 0 : 1), cost[at - width] + 1, cost[at - 1] + 1);
    }
  }
  let end = 0;
  for (let column = 1; column <= columns; column += 1) if (cost[rows * width + column] <= cost[rows * width + end]) end = column;
  // Among equally good endings, the one nearest to the number of words typed.
  for (let column = 0; column <= columns; column += 1) {
    if (cost[rows * width + column] === cost[rows * width + end] && Math.abs(column - rows) < Math.abs(end - rows)) end = column;
  }

  const slips: ExamScore['slips'] = [];
  let correct = 0;
  let row = rows;
  let column = end;
  while (row > 0 || column > 0) {
    const at = row * width + column;
    const same = row > 0 && column > 0 && typed[row - 1] === wanted[column - 1];
    if (row > 0 && column > 0 && cost[at] === cost[at - width - 1] + (same ? 0 : 1)) {
      if (same) correct += typed[row - 1].length + 1;
      else slips.push({ wanted: wanted[column - 1], typed: typed[row - 1] });
      row -= 1;
      column -= 1;
    } else if (row > 0 && cost[at] === cost[at - width] + 1) {
      slips.push({ wanted: '', typed: typed[row - 1] });
      row -= 1;
    } else {
      slips.push({ wanted: wanted[column - 1], typed: '' });
      column -= 1;
    }
  }
  slips.reverse();
  if (cut && !wanted[end]?.startsWith(cut)) slips.push({ wanted: wanted[end] ?? '', typed: cut });
  else correct += cut.length;

  const words = rows + (cut ? 1 : 0);
  const presses = typedText.length;
  const rounded = (value: number) => Math.round(value * 10) / 10;
  return {
    presses, words, slips,
    mistakes: slips.length,
    errorPercent: words ? Math.min(100, rounded(slips.length / words * 100)) : 0,
    grossWpm: rounded(presses / 5 / minutes),
    netWpm: rounded(Math.min(correct, presses) / 5 / minutes),
  };
}

export function examVerdict(exam: Exam, score: ExamScore, minutes: number, limit: number) {
  const fastEnough = score.presses >= pressesNeeded(exam, minutes);
  const cleanEnough = score.words > 0 && score.errorPercent <= limit;
  return { fastEnough, cleanEnough, passed: fastEnough && cleanEnough };
}
