import { getKeyHint, keyboardRows } from './fingers';

const leftFingers = ['little finger', 'ring finger', 'middle finger', 'index finger', 'thumb'];
const rightFingers = [...leftFingers].reverse();

export default function KeyboardGuide({ character, showNumbers }: { character: string; showNumbers: boolean }) {
  const hint = getKeyHint(character);
  const keyName = character === ' ' ? 'Space' : character.toUpperCase();
  const rows = showNumbers ? keyboardRows : keyboardRows.slice(1);

  return (
    <div className="keyboard-guide">
      <p className="keyboard-instruction">
        {hint ? <><kbd>{keyName}</kbd><span><strong>{hint.hand ? `${hint.hand} ${hint.finger}` : hint.finger}</strong>{hint.shift && ' + Shift'}</span></> : 'Great work, you reached the end.'}
      </p>
      <div className="keyboard" aria-hidden="true">
        {rows.map((row) => (
          <div className={`keyboard-row keyboard-row-${keyboardRows.indexOf(row)}`} key={row}>
            {Array.from(row).map((key) => (
              <span key={key} className={`keycap${hint?.key === key ? ' keycap-next' : ''}${key === 'f' || key === 'j' ? ' keycap-bump' : ''}`}>{key.toUpperCase()}</span>
            ))}
          </div>
        ))}
        <div className="keyboard-row"><span className={`keycap keycap-space${hint?.key === ' ' ? ' keycap-next' : ''}`} /></div>
      </div>
      <div className="hands" aria-hidden="true">
        {([['left', leftFingers], ['right', rightFingers]] as const).map(([hand, fingers]) => (
          <div className="hand" key={hand}>
            {fingers.map((finger) => (
              <i key={finger} className={`finger finger-${finger.split(' ')[0]}${hint?.finger === finger && (hint.hand === hand || hint.hand === null) ? ' finger-active' : ''}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
