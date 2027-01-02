import { useMemo, type CSSProperties } from 'react';
import { getKeyHint, keyboardRows, type Hand } from './fingers';
import type { Lesson } from './lessons';
import { t, tx } from '../../lib/i18n';

const HOME = 'asdfjkl;';
/** Little finger to index finger, as they lie on the home row. */
const homeKeys: Record<Hand, string> = { left: 'asdf', right: ';lkj' };
const fingerNames = ['little finger', 'ring finger', 'middle finger', 'index finger'];
const fingerLengths = [74, 100, 114, 102];
/** How far each row sits to the right of the number row, in keys, as on a real keyboard. */
const rowShift = [0, 0.5, 0.75, 1.25];

/** Which key comes next and which finger presses it, in words. */
export function KeyInstruction({ character }: { character: string }) {
  const hint = getKeyHint(character);
  if (!hint) return <p className="kg-say">{t('Great work, you reached the end.')}</p>;
  return (
    <p className="kg-say">
      {tx('Press {0} with your {1}', <b>{character === ' ' ? t('Space') : character.toUpperCase()}</b>, <strong>{t(hint.hand ? `${hint.hand} ${hint.finger}` : hint.finger)}</strong>)}
      {hint.shift && <> {tx('while holding {0}', <strong>{t('Shift')}</strong>)}</>}
    </p>
  );
}

/** The keys a lesson introduces. "A S D F" style lessons name single keys; others ("WORD PRACTICE") name a skill instead. */
function introducedKeys({ keys }: Lesson) {
  const names = keys.split(/\s+/).filter(Boolean);
  return new Set(names.every((name) => name.length === 1) ? names.map((name) => name.toLowerCase()) : []);
}

interface KeyboardGuideProps {
  /** The one to press next. */
  character: string;
  showNumbers: boolean;
  lesson: Lesson;
  /** Before the start: show where the hands rest instead of the next key. */
  resting: boolean;
}

export default function KeyboardGuide({ character, showNumbers, lesson, resting }: KeyboardGuideProps) {
  // Keys this lesson practises; the others are faded. The new ones are picked out in gold before the start.
  const lessonKeys = useMemo(() => new Set(lesson.text.toLowerCase().replace(/ /g, '')), [lesson]);
  const newKeys = useMemo(() => introducedKeys(lesson), [lesson]);
  const hint = resting ? null : getKeyHint(character);
  const firstRow = showNumbers ? 0 : 1;
  const isNew = (key: string) => resting && newKeys.has(key);
  const newFingers = new Set(resting ? Array.from(newKeys).map((key) => { const at = getKeyHint(key); return `${at?.hand} ${at?.finger}`; }) : []);

  return (
    <div className="kg" aria-hidden="true">
      <div className="kg-board" style={{ '--cols': 11.75 - rowShift[firstRow] } as CSSProperties}>
        {keyboardRows.slice(firstRow).map((row, index) => (
          <div className="kg-row" key={row} style={{ '--shift': rowShift[index + firstRow] - rowShift[firstRow] } as CSSProperties}>
            {Array.from(row).map((key) => {
              const inUse = resting ? HOME.includes(key) : lessonKeys.has(key);
              return <span key={key} className={`kg-key${hint?.key === key ? ' kg-next' : isNew(key) ? ' kg-new' : inUse ? ' kg-use' : ''}${key === 'f' || key === 'j' ? ' kg-bump' : ''}`}>{key.toUpperCase()}</span>;
            })}
          </div>
        ))}
        <div className="kg-row" style={{ '--shift': 3.25 - rowShift[firstRow] } as CSSProperties}><span className={`kg-key kg-space${hint?.key === ' ' ? ' kg-next' : ''}`}>{t('space')}</span></div>
      </div>
      <div className="kg-hands">
        {(['left', 'right'] as const).map((hand) => {
          // The right hand is the left one mirrored; the letters must not be, so each x is flipped by hand.
          const x = (left: number, width: number) => (hand === 'left' ? left : 176 - left - width);
          const thumbTurn = `rotate(${hand === 'left' ? 38 : -38} ${x(122, 30) + 15} 151)`;
          return (
            <svg viewBox="0 0 176 200" key={hand}>
              <rect className={hint?.finger === 'thumb' ? 'kg-lit' : ''} x={x(122, 30)} y="112" width="30" height="78" rx="15" transform={thumbTurn} />
              {fingerNames.map((finger, index) => {
                const lit = hint?.hand === hand && hint.finger === finger;
                return (
                  <g key={finger} className={lit ? 'kg-lit' : newFingers.has(`${hand} ${finger}`) ? 'kg-soon' : ''}>
                    <rect x={x(index * 34, 30)} y={114 - fingerLengths[index]} width="30" height={fingerLengths[index] + 34} rx="15" />
                    <text x={x(index * 34, 30) + 15} y={114 - fingerLengths[index] + 21}>{(lit ? hint.key : homeKeys[hand][index]).toUpperCase()}</text>
                  </g>
                );
              })}
              <path d={`M${x(0, 132) + 10} 122h112a10 10 0 0 1 10 10v24a40 40 0 0 1-40 40h-52a40 40 0 0 1-40-40v-24a10 10 0 0 1 10-10Z`} />
            </svg>
          );
        })}
      </div>
    </div>
  );
}
