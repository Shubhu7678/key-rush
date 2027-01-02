import { drawnLetters, hasHindi } from '../lib/hindi';

/** Where the word being typed starts and ends. */
function findWord(passage: string, typed: string) {
  const start = passage.lastIndexOf(' ', typed.length - 1) + 1;
  const space = passage.indexOf(' ', start);
  return { start, end: space === -1 ? passage.length : space };
}

interface PassageTextProps {
  passage: string;
  typed: string;
  /** Marks the next letter. */
  showNext: boolean;
  /** Marks the word being typed. */
  showWord?: boolean;
}

/** A passage letter by letter: right, wrong, or still to come. A Hindi letter can be several characters. */
export default function PassageText({ passage, typed, showNext, showWord = false }: PassageTextProps) {
  const word = findWord(passage, typed);
  let from = 0;
  const letters = (
    <>
      {drawnLetters(passage).map((character) => {
        const index = from;
        from += character.length;
        const value = typed.slice(index, from);
        const wrong = !character.startsWith(value);
        const isNext = typed.length >= index && typed.length < from && showNext;
        const state = `${isNext ? ' race-char-current' : ''}${wrong ? ' race-char-wrong' : value.length === character.length ? ' race-char-correct' : ''}`;
        const inWord = showWord && index >= word.start && index < word.end;
        return <span className={`race-char${state}${inWord ? ' race-char-word' : ''}`} key={index}>{character}</span>;
      })}
    </>
  );
  return hasHindi(passage) ? <span className="hindi-text" lang="hi">{letters}</span> : letters;
}
