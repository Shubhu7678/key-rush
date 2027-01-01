import { GOAL_DONE } from './typingTime';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import ErrorState from './ErrorState';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Flame, RotateCcw, Swords } from 'lucide-react';
import { createChallenge, getDaily, knownDaily, type Account } from './api';
import DailyRun, { DailyGraph } from './DailyRun';
import { addGuestRun, guestBest } from './guestRuns';
import { notSavedNote, saveRun } from './unsavedRuns';
import { Confetti } from './LessonResults';
import { calculateKeyStats } from './keyStats';
import Lane from './Lane';
import { PageSkeleton } from './Loading';
import { CountUp } from './motion';
import { ordinal } from './RaceRecord';
import { ShareDialog } from './pages';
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

export default function DailyPage({ user, token, goalReached, onSaved }: { user: Account | null; token: string; goalReached: boolean; onSaved: () => void }) {
  const [daily, setDaily] = useState(() => knownDaily(token));
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [note, setNote] = useState('');
  const [sharing, setSharing] = useState(false);

  const load = useCallback(() => {
    const stop = new AbortController();
    getDaily(token, stop.signal).then((next) => { if (!stop.signal.aborted) setDaily(next); }).catch((reason) => { if (!stop.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not load today’s challenge.'); });
    return () => stop.abort();
  }, [token]);
  useEffect(load, [load]);

  if (error) return <div className="game-zone"><ErrorState message={error} onRetry={() => { setError(''); load(); }} /></div>;
  if (!daily) return <div className="game-zone"><PageSkeleton shape="race" label="Loading today’s challenge" /></div>;

  // A guest has no server record, so their days come from this browser.
  const week = (daily.week ?? []).map((day) => ({ date: day.date, wpm: user ? day.wpm : guestBest((run) => run.dailyDate === day.date) || null }));
  const myBest = Math.max(daily.you?.wpm ?? 0, user ? 0 : guestBest((run) => run.dailyDate === daily.date), result?.metrics.wpm ?? 0);
  // Today's bar shows the run just typed, without waiting for it to be saved.
  for (const day of week) if (day.date === daily.date && myBest > 0) day.wpm = myBest;
  const yesterday = week[week.length - 2]?.wpm ?? null;
  const pace = yesterday ? { wpm: yesterday, label: 'yesterday' } : myBest > 0 ? { wpm: myBest, label: 'your best' } : null;
  const showResults = myBest > 0 && !retrying;
  const score = result?.metrics.wpm ?? myBest;
  const accuracy = result?.metrics.accuracy ?? daily.you?.accuracy ?? null;
  const change = yesterday ? Math.round(score) - Math.round(yesterday) : null;
  const gain = change !== null && change > 0 ? change : 0;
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
    if (!token) { addGuestRun(record); onSaved(); setNote('Saved on this device. Create an account to join today’s leaderboard.'); return; }
    setNote('Saving your result…');
    saveRun(token, record)
      .then(({ session }) => { setNote(`Saved. +${session.xpEarned ?? 0} XP`); load(); onSaved(); })
      .catch((reason) => setNote(notSavedNote(reason)));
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

  // Bars start well above zero, so days a few WPM apart still look different. The lowest is over half height.
  const speeds = week.flatMap((day) => (day.wpm ? [day.wpm] : []));
  const fastest = Math.max(...speeds, 1);
  const span = Math.max((fastest - Math.min(...speeds, fastest)) / 0.45, fastest * 0.4);
  const weekBars = speeds.length > 0 && (
    <section className="dr-week" aria-labelledby="daily-week">
      <div className="dr-title"><h2 id="daily-week">Your week</h2><span>{speeds.length} of 7 days</span></div>
      <ol>
        {week.map((day, index) => {
          const today = day.date === daily.date;
          return (
            <li className={`${day.wpm ? '' : 'dr-day-empty'} ${today ? 'dr-day-today' : ''}`} style={{ '--share': day.wpm ? 1 - (fastest - day.wpm) / span : 0, '--order': index } as CSSProperties} key={day.date}>
              <b>{day.wpm ? Math.round(day.wpm) : <span className="visually-hidden">Not played</span>}</b>
              <i aria-hidden="true" />
              <small>{today ? 'Today' : dayLabel(day.date, { weekday: 'short' })}</small>
            </li>
          );
        })}
      </ol>
    </section>
  );

  const top = Math.max(1, daily.rows[0]?.wpm ?? 1);
  // Only the top of a long board is sent, so your own lane may have to be added below it.
  const mine = daily.you && user && !daily.rows.some((row) => row.isYou)
    ? { ...daily.you, name: user.name, username: user.username ?? null, country: user.country ?? null, isYou: true } : null;
  const board = (
    <section className="dr-board" aria-labelledby="daily-board">
      <div className="dr-title"><h2 id="daily-board">Today’s board</h2><span>{daily.players} {daily.players === 1 ? 'typist' : 'typists'}</span></div>
      {daily.rows.length > 0 && (
        <ol className="lbt-rows">
          {daily.rows.map((row, index) => <Lane row={row} top={top} order={index} showFlag key={row.username ?? `${row.rank}-${row.name}`} />)}
          {mine && <><li className="lbt-skip" aria-hidden="true">⋯</li><Lane row={mine} top={top} order={daily.rows.length} showFlag /></>}
        </ol>
      )}
      <p className="dr-note">
        {!user ? <><Link to="/signup">Create a free account</Link> to appear here.</>
          : nextUp ? <>Type <strong>{Math.floor(nextUp.wpm) + 1} wpm</strong> to pass {nextUp.name.split(' ')[0]}.</>
            : mine ? `You are number ${mine.rank} of ${daily.players} today.`
              : !daily.you ? 'Finish today’s passage to join the board.'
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
          <div className="dr-room"><div className="dr-top">
            <div className="dr-score">
              <p className="dr-done-tag"><Check size={16} aria-hidden="true" /> Done for today{daily.you && `, ${ordinal(daily.you.rank)} place`}</p>
              <p className="dr-wpm"><strong><CountUp value={Math.round(score)} run /></strong> WPM</p>
              <p className="dr-facts">
                {gain > 0 ? <span><b className="dr-gain">{gain} faster</b> than yesterday</span>
                  : yesterday ? <span>{change === 0 ? 'Level with yesterday' : <>Yesterday <b>{Math.round(yesterday)}</b></>}</span> : null}
                {accuracy !== null && <span><b>{Math.round(accuracy)}%</b> accuracy</span>}
                {result && Math.round(myBest) > Math.round(result.metrics.wpm) && <span>Best today <b>{Math.round(myBest)}</b></span>}
              </p>
              <div className="dr-actions">
                <button type="button" className="primary-button" onClick={retry}><RotateCcw size={15} /> Beat {Math.round(myBest)}</button>
                {result && <button type="button" className="secondary-button" onClick={() => setSharing(true)}><Swords size={15} /> Challenge a friend</button>}
                <Link to="/" className="secondary-button">Speed test <ArrowRight size={15} /></Link>
              </div>
              {note && <p className="dr-saved" role="status">{note}{goalReached && note.startsWith('Saved') && ` ${GOAL_DONE}.`}</p>}
            </div>
            {weekBars}
          </div></div>
          {result && <DailyGraph samples={result.samples} seconds={result.seconds} pace={yesterday ? pace : null} />}
          {board}
        </div>
      ) : (
        <div className="dr-ready">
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
          {retrying && <button type="button" className="dr-link" onClick={() => setRetrying(false)}>Back to your result</button>}
          <div className="dr-room"><div className="dr-top">
            <dl className="dr-strip">
              <div><dt>Day streak</dt><dd>{user ? daily.streak : '–'}</dd></div>
              <div><dt>Yesterday</dt><dd>{yesterday ? <>{Math.round(yesterday)} <small>wpm</small></> : '–'}</dd></div>
              <div><dt>Played today</dt><dd>{daily.players}</dd></div>
              <div><dt>Bonus</dt><dd>{myBest > 0 ? <Check size={24} aria-label="Collected" /> : <>20 <small>XP</small></>}</dd></div>
            </dl>
            {weekBars}
          </div></div>
          {daily.rows.length > 0 && board}
        </div>
      )}

      {share}
    </div>
  );
}
