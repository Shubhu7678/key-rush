import { useCallback, useEffect, useState } from 'react';
import ErrorState from './ErrorState';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Flame, RotateCcw, Swords } from 'lucide-react';
import { createChallenge, getDaily, saveSession, type Account, type DailyChallenge } from './api';
import { countryFlag } from './countries';
import DailyRun, { DailyGraph } from './DailyRun';
import { addGuestRun, guestBest } from './guestRuns';
import { Confetti } from './LessonResults';
import { calculateKeyStats } from './keyStats';
import { PageSkeleton } from './Loading';
import { ordinal } from './RaceRecord';
import ShareDialog from './ShareDialog';
import type { RunResult } from './TypingRun';

const pad = (value: number) => String(value).padStart(2, '0');

/** Ticks down to the next passage. */
function Countdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const endsAt = Date.now() + seconds * 1000;
    const timer = window.setInterval(() => setLeft(Math.max(0, Math.round((endsAt - Date.now()) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);
  return <strong className="dc-clock">{pad(Math.floor(left / 3600))}:{pad(Math.floor(left % 3600 / 60))}:{pad(left % 60)}</strong>;
}

const dayLabel = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00.000Z`).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' });

export default function DailyPage({ user, token, onSaved }: { user: Account | null; token: string; onSaved: () => void }) {
  const [daily, setDaily] = useState<DailyChallenge | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [note, setNote] = useState('');
  const [sharing, setSharing] = useState(false);

  const load = useCallback(() => {
    getDaily(token).then(setDaily).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load today’s challenge.'));
  }, [token]);
  useEffect(load, [load]);

  if (error) return <div className="game-zone"><ErrorState message={error} onRetry={() => { setError(''); load(); }} /></div>;
  if (!daily) return <div className="game-zone"><PageSkeleton shape="race" label="Loading today’s challenge" /></div>;

  // A guest has no server record, so their days come from this browser.
  const week = (daily.week ?? []).map((day) => ({ date: day.date, wpm: user ? day.wpm : guestBest((run) => run.dailyDate === day.date) || null }));
  const myBest = Math.max(daily.you?.wpm ?? 0, user ? 0 : guestBest((run) => run.dailyDate === daily.date), result?.metrics.wpm ?? 0);
  const yesterday = week[week.length - 2]?.wpm ?? null;
  const pace = yesterday ? { wpm: yesterday, label: 'yesterday' } : myBest > 0 ? { wpm: myBest, label: 'your best' } : null;
  const showResults = myBest > 0 && !retrying;
  const score = result?.metrics.wpm ?? myBest;
  const accuracy = result?.metrics.accuracy ?? daily.you?.accuracy ?? null;
  const change = yesterday ? Math.round(score) - Math.round(yesterday) : null;
  // The speed that moves you up one place.
  const nextUp = daily.you && daily.you.rank > 1 ? daily.rows[daily.you.rank - 2] : null;

  function finish(run: RunResult) {
    if (!daily) return;
    setResult(run);
    setRetrying(false);
    const record = {
      lessonId: 'daily', mode: 'daily' as const, dailyDate: daily.date, difficulty: 'medium' as const, timeLimitSeconds: 0 as const,
      wordCount: 0, quoteLength: 'long' as const, includePunctuation: true, includeNumbers: false,
      wpm: run.metrics.wpm, accuracy: run.metrics.accuracy, mistakes: run.metrics.mistakes, durationSeconds: run.seconds,
      keyStats: calculateKeyStats(daily.passage, run.typed),
    };
    if (!token) { addGuestRun(record); setNote('Saved on this device. Create an account to join today’s leaderboard.'); return; }
    setNote('Saving your result…');
    saveSession(token, record)
      .then(({ session }) => { setNote(`Saved. +${session.xpEarned ?? 0} XP`); load(); onSaved(); })
      .catch(() => setNote('Could not save this attempt.'));
  }

  function retry() {
    setResult(null);
    setNote('');
    setAttempt((value) => value + 1);
    setRetrying(true);
  }

  function invite() {
    navigator.clipboard?.writeText(`${window.location.origin}/daily`).then(() => setCopied(true)).catch(() => {});
  }

  const share = sharing && result ? (
    <ShareDialog
      name={user?.name ?? 'A KeyRush typist'}
      country={user?.country ?? null}
      wpm={result.metrics.wpm}
      accuracy={result.metrics.accuracy}
      label={`Daily challenge · ${new Date(`${daily.date}T00:00:00.000Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })}`}
      token={token}
      createLink={async () => {
        const { challenge } = await createChallenge(token, { name: user?.name, source: 'test', passage: daily.passage.slice(0, result.typed.length), wpm: result.metrics.wpm, accuracy: result.metrics.accuracy, timeline: [[0, 0], ...result.samples] });
        return `${window.location.origin}/challenge/${challenge.code}`;
      }}
      onClose={() => setSharing(false)}
    />
  ) : null;

  const weekStrip = week.length > 0 && (
    <ol className="dr-week" aria-label="Your last 7 days">
      {week.map((day) => {
        const today = day.date === daily.date;
        return (
          <li className={`${day.wpm ? 'dr-day-done' : ''} ${today ? 'dr-day-today' : ''}`} key={day.date}>
            <span>{day.wpm ? Math.round(day.wpm) : <span className="visually-hidden">Not played</span>}</span>
            <small>{today ? 'Today' : dayLabel(day.date, { weekday: 'short' })}</small>
          </li>
        );
      })}
    </ol>
  );

  const board = (
    <section className="dr-card" aria-labelledby="daily-board">
      <div className="dr-card-head"><h2 id="daily-board">Today’s board</h2><span>{daily.players} {daily.players === 1 ? 'typist' : 'typists'}</span></div>
      {daily.rows.length > 0 && (
        <ol className="dr-rows">
          {daily.rows.map((row) => (
            <li className={row.isYou ? 'dr-you' : ''} key={`${row.rank}-${row.username ?? row.name}`}>
              <b>{row.rank}</b>
              <span>{row.country && `${countryFlag(row.country)} `}{row.username ? <Link to={`/u/${row.username}`}>{row.name}</Link> : row.name}{row.isYou && <small> you</small>}</span>
              <small>{Math.round(row.accuracy)}%</small>
              <strong>{Math.round(row.wpm)}</strong>
            </li>
          ))}
        </ol>
      )}
      <p className="dr-note">
        {!user ? <><Link to="/signup">Create a free account</Link> to appear here.</>
          : nextUp ? <>Type <strong>{Math.floor(nextUp.wpm) + 1} WPM</strong> to pass {nextUp.name.split(' ')[0]}.</>
            : daily.players > 1 ? 'You’re leading. Hold it until midnight UTC.'
              : <>Nobody to race yet. <button type="button" onClick={invite}>{copied ? 'Link copied' : 'Invite a friend'}</button></>}
      </p>
    </section>
  );

  return (
    <div className="game-zone daily-page dr-page">
      <header className="dr-head">
        <h1>Daily challenge</h1>
        <span><Flame size={15} aria-hidden="true" /> {user ? `${daily.streak} day streak` : 'Sign in to keep a streak'}</span>
        <span>Next passage in <Countdown key={daily.endsInSeconds} seconds={daily.endsInSeconds} /></span>
      </header>

      {showResults ? (
        <div className="dr-results">
          {result && Math.round(myBest) <= Math.round(result.metrics.wpm) && <Confetti pieces={60} />}
          <div className="dr-score">
            <div>
              <p className="dr-done-tag"><Check size={15} aria-hidden="true" /> Done for today{daily.you && ` · ${ordinal(daily.you.rank)}`}</p>
              <p className="dr-wpm"><strong>{Math.round(score)}</strong> WPM</p>
              {change !== null && <p className={`dr-change ${change < 0 ? 'dr-down' : ''}`}>{change === 0 ? 'Level with yesterday' : `${change > 0 ? '▲' : '▼'} ${Math.abs(change)} on yesterday`}</p>}
              {accuracy !== null && <p className="dr-acc"><strong>{Math.round(accuracy)}%</strong> accuracy{result && ` in ${result.seconds}s`}</p>}
              {result && Math.round(myBest) > Math.round(result.metrics.wpm) && <p className="dr-acc">Your best today is {Math.round(myBest)} WPM.</p>}
            </div>
            {result ? <DailyGraph samples={result.samples} seconds={result.seconds} pace={yesterday ? pace : null} /> : <p className="dr-passage">{daily.passage}</p>}
          </div>
          {note && <p className="dr-saved" role="status">{note}</p>}
          <div className="dr-cards">
            {board}
            <section className="dr-card">
              <div className="dr-card-head"><h2>Your week</h2><span>{week.filter((day) => day.wpm).length} of 7 days</span></div>
              {weekStrip}
            </section>
          </div>
          <div className="dr-actions">
            <button className="primary-button" onClick={retry}><RotateCcw size={15} /> Beat {Math.round(myBest)}</button>
            {result && <button className="secondary-button" onClick={() => setSharing(true)}><Swords size={15} /> Challenge a friend</button>}
            <Link to="/" className="secondary-button">Speed test <ArrowRight size={15} /></Link>
          </div>
        </div>
      ) : (
        <div className="dr-ready">
          {weekStrip}
          <DailyRun
            key={attempt}
            passage={daily.passage}
            pace={pace}
            onFinish={finish}
            heading={(
              <div className="dr-intro">
                <p><strong>{dayLabel(daily.date, { month: 'short', day: 'numeric' })}</strong> today’s passage · {daily.passage.split(/\s+/).length} words</p>
                <p>{pace ? <>{pace.label === 'yesterday' ? 'Yesterday' : 'Your best'} <b>{Math.round(pace.wpm)}</b> · beat it</> : 'One passage, the same for everyone'}</p>
              </div>
            )}
          />
          <dl className="dr-strip">
            <div><dd>{user ? daily.streak : '–'}</dd><dt>day streak</dt></div>
            <div><dd>{yesterday ? Math.round(yesterday) : '–'}</dd><dt>yesterday</dt></div>
            <div><dd>{daily.players}</dd><dt>in today</dt></div>
            <div><dd>{myBest > 0 ? <Check size={20} aria-label="Collected" /> : '+20'}</dd><dt>bonus XP</dt></div>
          </dl>
          {retrying ? <button type="button" className="dr-link" onClick={() => setRetrying(false)}>Back to your result</button>
            : daily.rows.length > 0 && <details className="dr-peek"><summary>See today’s board</summary>{board}</details>}
        </div>
      )}

      {share}
    </div>
  );
}
