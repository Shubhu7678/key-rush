import { useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { calculateKeyStats } from '../../lib/keyStats';
import { notSavedNote, saveRun } from '../../lib/unsavedRuns';
import DailyGraph from '../daily/DailyGraph';
import DailyRun from '../daily/DailyRun';
import type { RunResult } from '../practice/TypingRun';
import { keepOwnText, OWN_LEAST, OWN_MOST, readOwnText, typeable } from './ownText';

/** Practise with anything: notes, a speech, code. The text itself never leaves this browser. */
export default function OwnTextPage({ token, onSaved }: { token: string; onSaved: () => void }) {
  const [draft, setDraft] = useState(readOwnText);
  const [passage, setPassage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<RunResult | null>(null);
  const [note, setNote] = useState('');
  const clean = typeable(draft);
  const words = clean.split(/\s+/).filter(Boolean).length;
  const short = clean.length < OWN_LEAST;

  function begin(text: string) {
    setPassage(text);
    setResult(null);
    setNote('');
    setAttempt((value) => value + 1);
    window.scrollTo({ top: 0 });
  }

  function finish(run: RunResult) {
    setResult(run);
    if (!token) return;
    setNote('Saving…');
    saveRun(token, {
      lessonId: 'own', mode: 'own', difficulty: 'medium', timeLimitSeconds: 0, wordCount: 0, quoteLength: 'long', includePunctuation: true, includeNumbers: false,
      wpm: Math.min(300, run.metrics.wpm), accuracy: run.metrics.accuracy, mistakes: run.metrics.mistakes, durationSeconds: Math.min(3600, run.seconds),
      keyStats: calculateKeyStats(passage, run.typed),
    }).then(() => { setNote('Added to your typing time. Your own texts don’t change your records.'); onSaved(); }).catch((reason) => setNote(notSavedNote(reason)));
  }

  if (passage && result) return (
    <div className="game-zone dr-page ow">
      <div className="dr-results">
        <div className="dr-score">
          <p className="dr-wpm"><strong>{Math.round(result.metrics.wpm)}</strong> WPM</p>
          <p className="dr-facts"><span><b>{Math.round(result.metrics.accuracy)}%</b> accuracy</span><span><b>{result.metrics.mistakes}</b> {result.metrics.mistakes === 1 ? 'mistake' : 'mistakes'}</span><span><b>{result.seconds}s</b></span></p>
          <div className="dr-actions">
            <button type="button" className="primary-button" onClick={() => begin(passage)}><RotateCcw size={15} /> Type it again</button>
            <button type="button" className="secondary-button" onClick={() => setPassage('')}>Change the text</button>
          </div>
          <p className="dr-saved" role="status">{note}</p>
        </div>
        <DailyGraph samples={result.samples} seconds={result.seconds} pace={null} />
      </div>
    </div>
  );

  if (passage) return (
    <div className="game-zone dr-page ow">
      <DailyRun key={attempt} passage={passage} pace={null} onFinish={finish} scrolls
        heading={<div className="dr-intro"><p><strong>{passage.split(/\s+/).length}</strong> words</p><p><button type="button" className="ex-quiet" onClick={() => setPassage('')}>Change the text</button></p></div>} />
    </div>
  );

  return (
    <div className="game-zone ow">
      <header className="ex-head">
        <div><h1>Your own text</h1><p>Paste your notes, a speech or some code, and practise with that.</p></div>
        <button type="button" className="primary-button lobby-join" disabled={short} onClick={() => { keepOwnText(draft); begin(clean); }}>Start typing <ArrowRight size={18} /></button>
      </header>
      <textarea className="ex-box ow-box" value={draft} onChange={(event) => setDraft(event.target.value.slice(0, OWN_MOST * 2))} aria-label="Your text" placeholder="Paste or write your text here" spellCheck={false} autoFocus />
      <p className="ex-note">{short ? 'A sentence or more is enough.' : `${words} words.`}{draft.trim().length > OWN_MOST && ` Only the first ${OWN_MOST.toLocaleString()} characters are used.`} The text stays in this browser and is never sent to us.{!token && <> <Link to="/login">Sign in</Link> to add it to your typing time.</>}</p>
    </div>
  );
}
