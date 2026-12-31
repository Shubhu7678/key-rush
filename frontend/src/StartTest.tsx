import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, Keyboard, Zap } from 'lucide-react';
import { saveSession, type Account } from './api';
import { addGuestRun } from './guestRuns';
import { calculateKeyStats } from './keyStats';
import Logo from './Logo';
import { nextSpeedMilestone } from './progress';
import { easySentences } from './easySentences';
import TypingRun, { type RunResult } from './TypingRun';

export const STARTED_KEY = 'keyrush-started';
const SECONDS = 30;

function makePassage() {
  // Short, easy sentences, and more of them than anyone can finish in 30 seconds.
  const pool = [...easySentences.short];
  return Array.from({ length: 20 }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]).join(' ');
}

function describe(wpm: number) {
  if (wpm < 20) return { band: 'Just getting started', advice: 'A few lessons will double this quickly.' };
  if (wpm < 35) return { band: 'Beginner', advice: 'You know the keys. Practice will make them automatic.' };
  if (wpm < 50) return { band: 'Average typist', advice: 'A solid base. Past 50 WPM you’ll feel the difference.' };
  if (wpm < 70) return { band: 'Fast', advice: 'You’re quicker than most people. Time to race them.' };
  return { band: 'Very fast', advice: 'Excellent. Go and take a place on the leaderboard.' };
}

/** A new visitor's first 30 seconds: one clear thing to do, then a level and a target. */
export default function StartTest({ user, token }: { user: Account | null; token: string }) {
  const navigate = useNavigate();
  const [passage, setPassage] = useState(makePassage);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);

  function finish(run: RunResult) {
    setResult(run);
    setRunning(false);
    if (run.metrics.typedCharacters === 0) return;
    const record = {
      lessonId: 'sentence-mode', mode: 'time' as const, difficulty: 'easy' as const, timeLimitSeconds: 30 as const, wordCount: 0,
      quoteLength: 'short' as const, includePunctuation: false, includeNumbers: false,
      wpm: run.metrics.wpm, accuracy: run.metrics.accuracy, mistakes: run.metrics.mistakes, durationSeconds: run.seconds,
      keyStats: calculateKeyStats(passage.slice(0, run.typed.length), run.typed),
    };
    if (token) saveSession(token, record).catch(() => undefined);
    else addGuestRun(record);
  }

  const wpm = result ? Math.round(result.metrics.wpm) : 0;
  const level = describe(wpm);
  const target = nextSpeedMilestone(wpm);

  return (
    <main className="start-screen">
      <header>
        <Link to="/" className="start-brand"><Logo size={34} /> KeyRush</Link>
        <div className="start-links">
          <button type="button" className="start-skip" onClick={() => navigate('/')}>Skip for now</button>
          {/* A new browser opens here, also for someone who already has an account. */}
          {user
            ? <span className="start-user" title={`Signed in as ${user.name}`}><i aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</i><b><span className="visually-hidden">Signed in as </span>{user.name}</b></span>
            : !running && <Link to="/login" className="start-signin">Sign in</Link>}
        </div>
      </header>

      {!running && !result && (
        <section className="start-card start-intro">
          <span className="start-icon"><Zap size={26} fill="currentColor" /></span>
          <h1>How fast do you type?</h1>
          <p>Take a 30-second test. We’ll show your level and the next speed to aim for.{!user && ' No sign-up needed.'}</p>
          <button className="primary-button start-go" onClick={() => setRunning(true)} autoFocus>Start the test <ArrowRight size={17} /></button>
        </section>
      )}

      {running && (
        <section className="start-card">
          <h1 className="start-running">Type what you see</h1>
          <TypingRun passage={passage} limitSeconds={SECONDS} onFinish={finish} />
        </section>
      )}

      {result && (
        <section className="start-card start-result">
          <p className="start-eyebrow">{wpm ? level.band : 'No keys typed'}</p>
          <div className="run-score-wpm"><strong>{wpm}</strong><span>WPM</span></div>
          <p className="start-sub">{result.metrics.accuracy}% accuracy. {wpm ? level.advice : 'Have another go and type along with the text.'}</p>
          {wpm > 0 && (
            <div className="start-target">
              <span>Your next target</span>
              <strong>{target} WPM</strong>
              <span className="pg-goal-bar"><span style={{ width: `${wpm / target * 100}%` }} /></span>
              <small>{target - wpm} WPM to go</small>
            </div>
          )}
          <div className="start-next">
            {wpm < 25
              ? <Link to="/learn" className="primary-button start-go"><BookOpen size={16} /> Start the first lesson</Link>
              : <Link to="/daily" className="primary-button start-go"><CalendarDays size={16} /> Try today’s challenge</Link>}
            <button className="secondary-button" onClick={() => { setPassage(makePassage()); setResult(null); setRunning(true); }}>Try again</button>
            <Link to="/" className="secondary-button"><Keyboard size={15} /> More tests</Link>
          </div>
          {!user && wpm > 0 && <p className="start-save">Your result is saved on this device. <Link to="/signup">Create a free account</Link> to keep it and join the leaderboard.</p>}
        </section>
      )}
    </main>
  );
}
