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

/** A passage letter by letter: right, wrong, or still to come. */
export default function PassageText({ passage, typed, showNext, showWord = false }: PassageTextProps) {
  const word = findWord(passage, typed);
  return (
    <>
      {Array.from(passage).map((character, index) => {
        const value = typed[index];
        const state = value === undefined ? (index === typed.length && showNext ? ' race-char-current' : '') : value === character ? ' race-char-correct' : ' race-char-wrong';
        const inWord = showWord && index >= word.start && index < word.end;
        return <span className={`race-char${state}${inWord ? ' race-char-word' : ''}`} key={index}>{character}</span>;
      })}
    </>
  );
}
