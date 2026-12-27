import { useMemo, useState } from 'react';
import { Target } from 'lucide-react';
import { drillText, missedFrom } from './drill';
import type { Replay } from './replay';
import TypingRun, { type RunResult } from './TypingRun';

/** A short practice on what was just missed. Nothing here is saved or ranked. */
export default function WeakKeyDrill({ replay }: { replay: Replay }) {
  const missed = useMemo(() => missedFrom(replay.text, replay.keys), [replay]);
  const [passage, setPassage] = useState('');
  const [result, setResult] = useState<RunResult | null>(null);
  if (!missed.words.length) return null;

  const names = missed.keys.map((key) => key.toUpperCase()).join(', ');
  function start() {
    setResult(null);
    setPassage(drillText(missed));
  }

  if (!passage) {
    return (
      <div className="wk">
        <p>You missed {names ? <b>{names}</b> : 'a few spaces'}</p>
        <button type="button" className="secondary-button" onClick={start}><Target size={14} aria-hidden="true" /> Practise missed keys</button>
      </div>
    );
  }

  return (
    <div className="wk wk-open">
      <div className="wk-head">
        <p>Practice{names && <> for <b>{names}</b></>} · not saved to your records</p>
        <button type="button" onClick={() => setPassage('')}>Close</button>
      </div>
      {result ? (
        <div className="wk-done">
          <p><b>{Math.round(result.metrics.wpm)}</b> WPM · <b>{result.metrics.accuracy}%</b> accuracy</p>
          <button type="button" className="secondary-button" onClick={start}>Practise again</button>
        </div>
      ) : <TypingRun key={passage} passage={passage} onFinish={setResult} />}
    </div>
  );
}
