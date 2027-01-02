import { useEffect, useState } from 'react';
import type { GuestSummary } from '../../lib/guestRuns';
import { t, tx } from '../../lib/i18n';

const LINES = ['learn to type', 'without looking down'];
const FULL = LINES.join('\n');
/** The typing rests here, with the next key lit and waiting. */
const REST = FULL.indexOf('ooking');
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/** The headline types itself once, then waits on the next key. */
export function TypingLine() {
  const [typed, setTyped] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? REST : 0));
  useEffect(() => {
    if (typed >= REST) return;
    const timer = window.setTimeout(() => setTyped((count) => count + 1), typed === 0 ? 500 : 95);
    return () => window.clearTimeout(timer);
  }, [typed]);
  const next = FULL[typed];
  const isSpace = next === ' ' || next === '\n';
  let offset = 0;
  return (
    <>
      <p className="tl-text">
        <span className="visually-hidden">{t('Learn to type without looking down')}</span>
        {LINES.map((line) => {
          const start = offset;
          offset += line.length + 1;
          const done = Math.min(line.length, Math.max(0, typed - start));
          const here = typed >= start && typed <= start + line.length;
          return (
            <span className="tl-line" aria-hidden="true" key={line}>
              <span>{line.slice(0, done)}</span>{here && <i className="tl-caret" />}<span className="tl-rest">{line.slice(done)}</span>
            </span>
          );
        })}
      </p>
      <div className="tl-keys" aria-hidden="true">
        {ROWS.map((row) => (
          <div key={row}>{[...row].map((key) => <kbd key={key} className={`${key === next ? 'tl-next' : ''} ${key === 'f' || key === 'j' ? 'tl-home' : ''}`}>{key.toUpperCase()}</kbd>)}</div>
        ))}
        <div><kbd className={`tl-space ${isSpace ? 'tl-next' : ''}`} /></div>
      </div>
    </>
  );
}

/** What a guest has already done on this device, as the reason to make an account. */
export function KeepProgress({ summary }: { summary: GuestSummary }) {
  const { best, tests, accuracy, streak, minutes, recent } = summary;
  const top = Math.max(...recent);
  const low = Math.min(...recent);
  // The slowest bar keeps a third of the height, so small differences still show.
  const height = (wpm: number) => (top === low ? 100 : 34 + ((wpm - low) / (top - low)) * 66);
  const topIndex = recent.lastIndexOf(top);
  return (
    <>
      <div className="kp-copy">
        {/* A first slow score is not something to put in a headline. */}
        <h2>{tx('{0}{1}Don’t lose it.', best >= 20 ? <>{tx('You reached {0}.', <span>{t('{0} WPM', best)}</span>)}</> : <>{tx('You’ve made {0}.', <span>{t('a start')}</span>)}</>, <br />)}</h2>
        <p>{t('{0} saved only on this device. A free account keeps {1} for good.', tests === 1 ? t('This test is') : t('These tests are'), tests === 1 ? t('it') : t('them'))}</p>
      </div>
      <div className="kp-card">
        {recent.length >= 3 && (
          <div className="kp-bars" role="img" aria-label={t('Your last {0} tests in words per minute: {1}', recent.length, recent.join(', '))}>
            {recent.map((wpm, index) => <span key={index} className={index === topIndex ? 'kp-top' : ''}>{wpm}<i><i style={{ height: `${height(wpm)}%` }} /></i></span>)}
          </div>
        )}
        <dl className="kp-stats">
          <div><dt>{tests === 1 ? t('test') : t('tests')}</dt><dd>{tests}</dd></div>
          {accuracy >= 80 && <div><dt>{t('accuracy')}</dt><dd>{accuracy}%</dd></div>}
          {streak >= 2
            ? <div><dt>{t('streak')}</dt><dd>{t('{0} days', streak)}</dd></div>
            : <div><dt>{t('of practice')}</dt><dd>{t('{0} min', minutes)}</dd></div>}
        </dl>
      </div>
    </>
  );
}
