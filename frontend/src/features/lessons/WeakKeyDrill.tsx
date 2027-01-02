import { useState } from 'react';
import TypingRun, { type RunResult } from '../practice/TypingRun';
import { drillText, type missedFrom } from './drill';
import { t, tx } from '../../lib/i18n';

/** A short practice on what was just missed. Nothing here is saved or ranked. */
export default function WeakKeyDrill({ missed, onClose }: { missed: ReturnType<typeof missedFrom>; onClose: () => void }) {
  const [passage, setPassage] = useState(() => drillText(missed));
  const [result, setResult] = useState<RunResult | null>(null);
  const names = missed.keys.map((key) => key.toUpperCase()).join(', ');

  return (
    <div className="wk">
      <div className="wk-head">
        <p>{tx('Practice{0} · not saved to your records', names && <> {tx('for {0}', <b>{names}</b>)}</>)}</p>
        <button type="button" onClick={onClose}>{t('Close')}</button>
      </div>
      {result ? (
        <div className="wk-done">
          <p>{tx('{0} WPM · {1} accuracy', <b>{Math.round(result.metrics.wpm)}</b>, <b>{result.metrics.accuracy}%</b>)}</p>
          <button type="button" className="secondary-button" onClick={() => { setResult(null); setPassage(drillText(missed)); }}>{t('Practise again')}</button>
        </div>
      ) : <TypingRun key={passage} passage={passage} onFinish={setResult} />}
    </div>
  );
}
