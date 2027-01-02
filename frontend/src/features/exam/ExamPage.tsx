import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowRight, Award, Check, RotateCcw, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { createCertificate, type Account } from '../../api';
import { useBusy } from '../../lib/busy';
import { addGuestRun } from '../../lib/guestRuns';
import { notSavedNote, saveRun } from '../../lib/unsavedRuns';
import { Switch } from '../settings/SettingsPage';
import CertificateList from './CertificateList';
import { examPassage, EXAMS, examVerdict, LIMITS, pressesNeeded, scoreExam, TRY_MINUTES, type Exam, type ExamScore } from './exam';

interface Plan { exam: Exam; minutes: number; limit: number; backspace: boolean; passage: string }
interface Done { score: ExamScore; plan: Plan; seconds: number }

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The passage above and an empty box below, as in the real thing: nothing turns red until it is handed in. */
function ExamRun({ plan, onDone, onLeave }: { plan: Plan; onDone: (done: Done) => void; onLeave: () => void }) {
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [asking, setAsking] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const passage = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const latest = useRef('');
  latest.current = typed;
  const total = plan.minutes * 60;
  const running = startedAt !== null;
  useBusy(running ? 'test' : null);
  const left = running ? Math.max(0, Math.ceil(total - (now - startedAt) / 1000)) : total;

  const finish = useCallback((timeUp: boolean) => {
    if (finished.current || startedAt === null) return;
    finished.current = true;
    const used = Math.min(total, (Date.now() - startedAt) / 1000);
    // Handing in early only helps the speed of someone who typed the whole passage.
    const whole = latest.current.length >= plan.passage.length * 0.95;
    onDone({ plan, score: scoreExam(plan.passage, latest.current, (whole ? used : total) / 60, timeUp), seconds: Math.max(1, Math.round(used)) });
  }, [onDone, plan, startedAt, total]);

  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (startedAt === null) return;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() - startedAt >= total * 1000) finish(true);
    };
    const timer = window.setInterval(tick, 200);
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => { window.clearInterval(timer); window.removeEventListener('beforeunload', warn); };
  }, [startedAt, total, finish]);

  // Only what has been passed is dimmed. Nothing says whether it was right.
  const words = useMemo(() => plan.passage.split(/(\s+)/), [plan.passage]);
  const done = typed.split(/\s+/).filter(Boolean).length - (/\s$/.test(typed) || !typed ? 0 : 1);
  useLayoutEffect(() => {
    const view = passage.current;
    const word = view?.querySelectorAll<HTMLElement>('span')[done];
    if (!view || !word) return;
    const line = Number.parseFloat(getComputedStyle(view).lineHeight);
    const top = word.offsetTop - line;
    // Whole lines at a time, and only when the word has left the first two.
    if (top > view.scrollTop + 2 || word.offsetTop < view.scrollTop) view.scrollTo({ top: Math.max(0, top) });
  }, [done]);

  function type(event: FormEvent<HTMLTextAreaElement>) {
    const next = event.currentTarget.value;
    if (!plan.backspace && !next.startsWith(typed)) return;
    if (startedAt === null && next) { setStartedAt(Date.now()); setNow(Date.now()); }
    setTyped(next.slice(0, plan.passage.length * 2));
  }
  function key(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!plan.backspace && (event.key === 'Backspace' || event.key === 'Delete')) event.preventDefault();
  }

  return (
    <section className={`ex-run ${running ? 'ex-running' : ''}`} aria-label={plan.exam.name}>
      <div className="ex-hud">
        <p className="ex-left" role="timer"><strong>{clock(left)}</strong> {running ? 'left' : 'starts with your first key'}</p>
        <p>{plan.exam.presses ? <><b>{typed.length.toLocaleString()}</b> of {pressesNeeded(plan.exam, plan.minutes).toLocaleString()} key presses</> : <><b>{done}</b> words</>}</p>
      </div>
      <div className="ex-passage" ref={passage} tabIndex={0} aria-label="Passage">
        {words.map((word, index) => (index % 2 ? word : <span key={index} className={index / 2 < done ? 'ex-past' : ''}>{word}</span>))}
      </div>
      <textarea ref={box} className="ex-box" value={typed} onChange={type} onKeyDown={key} onPaste={(event) => event.preventDefault()} onDrop={(event) => event.preventDefault()} aria-label="Type the passage here" placeholder="Type the passage here" autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} />
      <div className="ex-foot">
        <p>{plan.backspace ? 'You can use Backspace to fix a word.' : 'Backspace is off, as in this exam. If a word goes wrong, type on.'}</p>
        {!running ? <button type="button" className="ex-quiet" onClick={onLeave}>Back</button>
          : asking ? <span className="ex-sure">Hand it in now? <button type="button" className="ex-quiet" onClick={() => finish(false)}>Yes, hand in</button><button type="button" className="ex-quiet" onClick={() => { setAsking(false); box.current?.focus(); }}>Keep typing</button></span>
            : <button type="button" className="ex-quiet" onClick={() => setAsking(true)}>Hand in</button>}
      </div>
    </section>
  );
}

function ExamResult({ done, onAgain, onChoose, note, sessionId, token }: { done: Done; onAgain: () => void; onChoose: () => void; note: string; sessionId: string; token: string }) {
  const { score, plan } = done;
  const { fastEnough, cleanEnough, passed } = examVerdict(plan.exam, score, plan.minutes, plan.limit);
  const full = plan.minutes === plan.exam.minutes;
  const navigate = useNavigate();
  const [making, setMaking] = useState(false);
  const [error, setError] = useState('');
  const needed = pressesNeeded(plan.exam, plan.minutes);
  async function certificate() {
    setMaking(true);
    setError('');
    try {
      navigate(`/certificate/${(await createCertificate(token, sessionId)).certificate.code}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not make the certificate.');
      setMaking(false);
    }
  }
  const Mark = ({ ok }: { ok: boolean }) => (ok ? <Check size={20} className="ex-ok" aria-label="Reached" /> : <X size={20} className="ex-no" aria-label="Not reached" />);
  return (
    <section className="ex-result" aria-live="polite">
      <p className="ex-kind">{plan.exam.name}{full ? '' : `, ${plan.minutes} minute try`}</p>
      <h1>{passed ? (full ? 'You passed' : 'On track to pass') : 'Not there yet'}</h1>
      <p className="ex-why">{passed ? 'Fast enough, with few enough mistakes.'
        : !fastEnough && !cleanEnough ? 'Both the speed and the mistakes need work. Start with the mistakes.'
          : !fastEnough ? 'Your typing is clean enough. Now it needs more speed.' : 'You are fast enough. Slow down a little and make fewer mistakes.'}</p>
      <dl className="ex-marks">
        <div><dt>{plan.exam.presses ? 'Key presses' : 'Speed'}</dt><dd>{plan.exam.presses ? score.presses.toLocaleString() : score.grossWpm}<small>{plan.exam.presses ? '' : ' wpm'}</small></dd><dd className="ex-need"><Mark ok={fastEnough} /> {plan.exam.presses ? `${needed.toLocaleString()} needed` : `${plan.exam.wpm} wpm needed`}</dd></div>
        <div><dt>Mistakes</dt><dd>{score.errorPercent}<small>%</small></dd><dd className="ex-need"><Mark ok={cleanEnough} /> {plan.limit}% allowed</dd></div>
        <div><dt>Correct words only</dt><dd>{score.netWpm}<small> wpm</small></dd><dd className="ex-need">{score.words} words typed, {score.mistakes} wrong</dd></div>
      </dl>
      <div className="ex-actions">
        <button type="button" className="primary-button" onClick={onAgain}><RotateCcw size={16} /> Try again</button>
        {passed && full && token && <button type="button" className="secondary-button" onClick={() => void certificate()} disabled={making || !sessionId}><Award size={16} /> {making ? 'Making it…' : 'Get certificate'}</button>}
        <button type="button" className="secondary-button" onClick={onChoose}>Other exams</button>
      </div>
      <p className="ex-note" role="status">{error || note || (!token && (passed && full ? <><Link to="/signup">Create an account</Link> to keep your results and get certificates.</> : 'Saved on this device.'))}</p>
      {score.slips.length > 0 && (
        <section className="ex-slips" aria-labelledby="ex-slips">
          <h2 id="ex-slips">What went wrong</h2>
          <ul>
            {score.slips.slice(0, 12).map((slip, index) => (
              <li key={index}>{!slip.typed ? <><b>{slip.wanted}</b><span>left out</span></> : !slip.wanted ? <><b>{slip.typed}</b><span>not in the passage</span></> : <><b>{slip.wanted}</b><span>you typed <i>{slip.typed}</i></span></>}</li>
            ))}
          </ul>
          {score.slips.length > 12 && <p className="ex-note">and {score.slips.length - 12} more</p>}
        </section>
      )}
    </section>
  );
}

export default function ExamPage({ user, token, onSaved }: { user: Account | null; token: string; onSaved: () => void }) {
  const [exam, setExam] = useState(EXAMS[0]);
  const [full, setFull] = useState(true);
  const [limit, setLimit] = useState<number>(5);
  const [backspace, setBackspace] = useState(EXAMS[0].backspace);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [note, setNote] = useState('');
  const [sessionId, setSessionId] = useState('');

  function start() {
    const minutes = full ? exam.minutes : TRY_MINUTES;
    setDone(null);
    setNote('');
    setSessionId('');
    setPlan({ exam, minutes, limit, backspace, passage: examPassage(exam, minutes) });
  }

  const finish = useCallback((result: Done) => {
    setPlan(null);
    setDone(result);
    window.scrollTo({ top: 0 });
    const { score, plan: used, seconds } = result;
    if (score.presses < 20) { setNote('Too little was typed to save this one.'); return; }
    const record = {
      lessonId: used.exam.id, mode: 'exam' as const, difficulty: 'hard' as const, timeLimitSeconds: (used.minutes * 60) as 120 | 600 | 900,
      wordCount: 0, quoteLength: 'long' as const, includePunctuation: true, includeNumbers: false,
      wpm: score.netWpm, accuracy: Math.max(0, 100 - score.errorPercent), mistakes: score.mistakes, durationSeconds: seconds,
      // Only the real length counts as passed.
      passed: used.minutes === used.exam.minutes && examVerdict(used.exam, score, used.minutes, used.limit).passed,
    };
    if (!token) { addGuestRun(record); onSaved(); return; }
    setNote('Saving your result…');
    saveRun(token, record)
      .then(({ session }) => { setSessionId(session._id); setNote(`Saved. +${session.xpEarned ?? 0} XP`); onSaved(); })
      .catch((reason) => setNote(notSavedNote(reason)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (plan) return <div className="game-zone ex"><ExamRun key={plan.passage} plan={plan} onDone={finish} onLeave={() => setPlan(null)} /></div>;
  if (done) return <div className="game-zone ex"><ExamResult done={done} note={note} sessionId={sessionId} token={token} onAgain={start} onChoose={() => setDone(null)} /></div>;

  return (
    <div className="game-zone ex ex-setup">
      <header className="ex-head">
        <div><h1>Exam practice</h1><p>Copy a passage against the clock, as in the real typing test. You see your mistakes after you hand it in.</p></div>
        <button type="button" className="primary-button lobby-join" onClick={start}>Start <ArrowRight size={18} /></button>
      </header>
      <div className="ex-list" role="radiogroup" aria-label="Exam">
        {EXAMS.map((item) => (
          <label key={item.id} className={item === exam ? 'ex-on' : ''}>
            <input type="radio" name="exam" checked={item === exam} onChange={() => { setExam(item); setBackspace(item.backspace); }} />
            <strong>{item.name}</strong><span>{item.about}</span>
          </label>
        ))}
      </div>
      <div className="set ex-options">
        <div className="set-row"><div><h3 id="ex-limit">Mistakes allowed</h3><p>This differs by post and category. Use the number in your own exam notice.</p></div>
          <div className="set-sizes" role="group" aria-labelledby="ex-limit">{LIMITS.map((value) => <button type="button" key={value} aria-pressed={limit === value} onClick={() => setLimit(value)}>{value}%</button>)}</div></div>
        <div className="set-row"><div><h3 id="ex-length">Length</h3><p>The full time counts as a pass. The short one is a quick try.</p></div>
          <div className="set-sizes" role="group" aria-labelledby="ex-length"><button type="button" aria-pressed={full} onClick={() => setFull(true)}>{exam.minutes} min</button><button type="button" aria-pressed={!full} onClick={() => setFull(false)}>{TRY_MINUTES} min</button></div></div>
        <div className="set-row"><div><h3 id="ex-back">Allow Backspace</h3><p id="ex-back-about">{exam.backspace ? 'On for this exam. Turn it off to make it harder.' : 'Railway notices do not allow corrections, so this is off.'}</p></div>
          <Switch id="ex-back" on={backspace} onChange={setBackspace} /></div>
      </div>
      <CertificateList token={token} />
      <p className="ex-note">{!user && <><Link to="/login">Sign in</Link> to get a certificate when you pass. </>}English tests only. KeyRush is for practice and is not connected to any exam board, so check your notice for the exact rules.</p>
    </div>
  );
}
