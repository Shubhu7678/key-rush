import { getKeyHint, keyboardRows } from './fingers';

const leftFingers = ['little finger', 'ring finger', 'middle finger', 'index finger', 'thumb'];
const rightFingers = [...leftFingers].reverse();
const fingerClass = (finger: string) => `f-${finger.split(' ')[0]}`;

export default function KeyboardGuide({ character, showNumbers, lessonKeys }: {
  character: string;
  showNumbers: boolean;
  /** Keys this lesson practises; the others are faded. Leave out to show every key normally. */
  lessonKeys?: Set<string>;
}) {
  const hint = getKeyHint(character);
  const keyName = character === ' ' ? 'Space' : character.toUpperCase();
  const rows = showNumbers ? keyboardRows : keyboardRows.slice(1);

  return (
    <div className="keyboard-guide">
      <p className="keyboard-instruction" aria-live="polite">
        {hint
          ? <><span>Press</span><kbd className={fingerClass(hint.finger)}>{keyName}</kbd><span>with your <strong>{hint.hand ? `${hint.hand} ${hint.finger}` : hint.finger}</strong>{hint.shift && <> while holding <strong>Shift</strong></>}</span></>
          : 'Great work, you reached the end.'}
      </p>
      <div className="keyboard" aria-hidden="true">
        {rows.map((row) => (
          <div className={`keyboard-row keyboard-row-${keyboardRows.indexOf(row)}`} key={row}>
            {Array.from(row).map((key) => {
              const finger = getKeyHint(key)?.finger ?? 'thumb';
              const dimmed = lessonKeys && !lessonKeys.has(key) && hint?.key !== key;
              return (
                <span key={key} className={`keycap ${fingerClass(finger)}${hint?.key === key ? ' keycap-next' : ''}${dimmed ? ' keycap-dim' : ''}${key === 'f' || key === 'j' ? ' keycap-bump' : ''}`}>{key.toUpperCase()}</span>
              );
            })}
          </div>
        ))}
        <div className="keyboard-row"><span className={`keycap keycap-space f-thumb${hint?.key === ' ' ? ' keycap-next' : ''}`}>space</span></div>
      </div>
      <div className="hands" aria-hidden="true">
        {([['left', leftFingers], ['right', rightFingers]] as const).map(([hand, fingers]) => (
          <div className="hand-block" key={hand}>
            <div className="hand">
              {fingers.map((finger) => (
                <i key={finger} className={`finger ${fingerClass(finger)} finger-${finger.split(' ')[0]}${hint?.finger === finger && (hint.hand === hand || hint.hand === null) ? ' finger-active' : ''}`} />
              ))}
            </div>
            <small>{hand} hand</small>
          </div>
        ))}
      </div>
    </div>
  );
}
