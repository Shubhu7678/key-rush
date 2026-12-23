import { getKeyHint, keyboardRows } from './fingers';

const leftFingers = ['little finger', 'ring finger', 'middle finger', 'index finger', 'thumb'];
const rightFingers = [...leftFingers].reverse();
const fingerClass = (finger: string) => `f-${finger.split(' ')[0]}`;

// Under the home row: which finger rests on each key. G, H and ' are reached, not rested on, so they stay blank.
const homeFingers: Record<string, string> = { a: 'little', s: 'ring', d: 'middle', f: 'index', j: 'index', k: 'middle', l: 'ring', ';': 'little' };

export default function KeyboardGuide({ character, showNumbers, lessonKeys, newKeys, fingerLabels, resting }: {
  character: string;
  showNumbers: boolean;
  /** Keys this lesson practises; the others are faded. Leave out to show every key normally. */
  lessonKeys?: Set<string>;
  /** The keys a lesson introduces, picked out in the accent colour. */
  newKeys?: Set<string>;
  /** Name the finger under each home-row key. */
  fingerLabels?: boolean;
  /** Before the start: show where the hands rest instead of the next key. */
  resting?: boolean;
}) {
  const hint = resting ? null : getKeyHint(character);
  const keyName = character === ' ' ? 'Space' : character.toUpperCase();
  const rows = showNumbers ? keyboardRows : keyboardRows.slice(1);

  return (
    <div className={`keyboard-guide ${resting ? 'keyboard-guide-resting' : ''}`}>
      <p className="keyboard-instruction" aria-live="polite">
        {resting
          ? <span>Rest your fingers on <b>A S D F</b> and <b>J K L ;</b>. Feel for the bumps on F and J.</span>
          : hint
          ? <><span>Press</span><kbd className={fingerClass(hint.finger)}>{keyName}</kbd><span>with your <strong>{hint.hand ? `${hint.hand} ${hint.finger}` : hint.finger}</strong>{hint.shift && <> while holding <strong>Shift</strong></>}</span></>
          : 'Great work, you reached the end.'}
      </p>
      <div className="keyboard" aria-hidden="true">
        {rows.map((row) => (
          <div className="keyboard-row-group" key={row}>
            <div className={`keyboard-row keyboard-row-${keyboardRows.indexOf(row)}`}>
              {Array.from(row).map((key) => {
                const finger = getKeyHint(key)?.finger ?? 'thumb';
                const dimmed = resting ? !'asdfjkl;'.includes(key) && !newKeys?.has(key) : lessonKeys && !lessonKeys.has(key) && hint?.key !== key;
                return (
                  <span key={key} className={`keycap ${fingerClass(finger)}${hint?.key === key ? ' keycap-next' : ''}${dimmed ? ' keycap-dim' : ''}${newKeys?.has(key) ? ' keycap-lesson' : ''}${key === 'f' || key === 'j' ? ' keycap-bump' : ''}`}>{key.toUpperCase()}</span>
                );
              })}
            </div>
            {fingerLabels && row === keyboardRows[2] && (
              <div className="keyboard-row keyboard-fingers">
                {Array.from(row).map((key) => <span key={key}>{homeFingers[key] ?? ''}</span>)}
              </div>
            )}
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
