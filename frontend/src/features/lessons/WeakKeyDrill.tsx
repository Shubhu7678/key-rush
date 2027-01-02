import { useState } from 'react';
import TypingRun, { type RunResult } from '../practice/TypingRun';
import { drillText, type missedFrom } from './drill';

/** A short practice on what was just missed. Nothing here is saved or ranked. */
export default function WeakKeyDrill({ missed, onClose }: { missed: ReturnType<typeof missedFrom>; onClose: () => void }) {
  const [passage, setPassage] = useState(() => drillText(missed));
  const [result, setResult] = useState<RunResult | null>(null);
  const names = missed.keys.map((key) => key.toUpperCase()).join(', ');

  return (
    <div className="wk">
      <div className="wk-head">
        <p>Practice{names && <> for <b>{names}</b></>} · not saved to your records</p>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      {result ? (
        <div className="wk-done">
          <p><b>{Math.round(result.metrics.wpm)}</b> WPM · <b>{result.metrics.accuracy}%</b> accuracy</p>
          <button type="button" className="secondary-button" onClick={() => { setResult(null); setPassage(drillText(missed)); }}>Practise again</button>
        </div>
      ) : <TypingRun key={passage} passage={passage} onFinish={setResult} />}
    </div>
  );
}
