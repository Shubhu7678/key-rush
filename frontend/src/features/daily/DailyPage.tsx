import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { ArrowRight, Check, Flame, RotateCcw, Swords } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getDaily, knownDaily, type Account } from '../../api';
import { ShareDialog } from '../../app/pages';
import Confetti from '../../components/Confetti';
import ErrorState from '../../components/ErrorState';
import Lane from '../../components/Lane';
import { PageSkeleton } from '../../components/Loading';
import { CountUp } from '../../components/motion';
import { dayText, ordinal, wordFor } from '../../lib/format';
import { addGuestRun, guestBest } from '../../lib/guestRuns';
import { calculateKeyStats } from '../../lib/keyStats';
import { GOAL_DONE } from '../../lib/typingTime';
import { notSavedNote, saveRun } from '../../lib/unsavedRuns';
import type { RunResult } from '../practice/TypingRun';
import { createChallengeLink } from '../race/challengeLink';
import DailyGraph from './DailyGraph';
import DailyRun from './DailyRun';
import { t, tx } from '../../lib/i18n';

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
    getDaily(token, stop.signal).then((next) => { if (!stop.signal.aborted) setDaily(next); }).catch((reason) => { if (!stop.signal.aborted) setError(reason instanceof Error ? reason.message : t('Could not load today’s challenge.')); });
    return () => stop.abort();
  }, [token]);
  useEffect(load, [load]);

  if (error) return <div className="game-zone"><ErrorState message={error} onRetry={() => { setError(''); load(); }} /></div>;
  if (!daily) return <div className="game-zone"><PageSkeleton shape="race" label={t('Loading today’s challenge')} /></div>;

  // A guest has no server record, so their days come from this browser.
  const week = (daily.week ?? []).map((day) => ({ date: day.date, wpm: user ? day.wpm : guestBest((run) => run.dailyDate === day.date) || null }));
  const myBest = Math.max(daily.you?.wpm ?? 0, user ? 0 : guestBest((run) => run.dailyDate === daily.date), result?.metrics.wpm ?? 0);
  // Today's bar shows the run just typed, without waiting for it to be saved.
  for (const day of week) if (day.date === daily.date && myBest > 0) day.wpm = myBest;
  const yesterday = week[week.length - 2]?.wpm ?? null;
  const pace = yesterday ? { wpm: yesterday, label: 'yesterday' } : myBest > 0 ? { wpm: myBest, label: t('your best') } : null;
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
    if (!token) { addGuestRun(record); onSaved(); setNote(t('Saved on this device. Create an account to join today’s leaderboard.')); return; }
    setNote(t('Saving your result…'));
    saveRun(token, record)
      .then(({ session }) => { setNote(t('Saved. +{0} XP', session.xpEarned ?? 0)); load(); onSaved(); })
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
      label={t('Daily challenge · {0}', dayText(daily.date, { day: 'numeric', month: 'short' }))}
      token={token}
      createLink={() => createChallengeLink(token, { name: user?.name, source: 'test', passage: daily.passage.slice(0, result.typed.length), wpm: result.metrics.wpm, accuracy: result.metrics.accuracy, timeline: [[0, 0], ...result.samples] })}
      onClose={() => setSharing(false)}
    />
  ) : null;

  // Bars start well above zero, so days a few WPM apart still look different. The lowest is over half height.
  const speeds = week.flatMap((day) => (day.wpm ? [day.wpm] : []));
  const fastest = Math.max(...speeds, 1);
  const span = Math.max((fastest - Math.min(...speeds, fastest)) / 0.45, fastest * 0.4);
  const weekBars = speeds.length > 0 && (
    <section className="dr-week" aria-labelledby="daily-week">
      <div className="dr-title"><h2 id="daily-week">{t('Your week')}</h2><span>{t('{0} of 7 days', speeds.length)}</span></div>
      <ol>
        {week.map((day, index) => {
          const today = day.date === daily.date;
          return (
            <li className={`${day.wpm ? '' : 'dr-day-empty'} ${today ? 'dr-day-today' : ''}`} style={{ '--share': day.wpm ? 1 - (fastest - day.wpm) / span : 0, '--order': index } as CSSProperties} key={day.date}>
              <b>{day.wpm ? Math.round(day.wpm) : <span className="visually-hidden">{t('Not played')}</span>}</b>
              <i aria-hidden="true" />
              <small>{today ? t('Today') : dayText(day.date, { weekday: 'short' })}</small>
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
      <div className="dr-title"><h2 id="daily-board">{t('Today’s board')}</h2><span>{daily.players} {wordFor(daily.players, 'typist')}</span></div>
      {daily.rows.length > 0 && (
        <ol className="lbt-rows">
          {daily.rows.map((row, index) => <Lane row={row} top={top} order={index} showFlag key={row.username ?? `${row.rank}-${row.name}`} />)}
          {mine && <><li className="lbt-skip" aria-hidden="true">⋯</li><Lane row={mine} top={top} order={daily.rows.length} showFlag /></>}
        </ol>
      )}
      <p className="dr-note">
        {!user ? <>{tx('{0} to appear here.', <Link to="/signup">{t('Create a free account')}</Link>)}</>
          : nextUp ? <>{tx('Type {0} to pass {1}.', <strong>{t('{0} wpm', Math.floor(nextUp.wpm) + 1)}</strong>, nextUp.name.split(' ')[0])}</>
            : mine ? t('You are number {0} of {1} today.', mine.rank, daily.players)
              : !daily.you ? t('Finish today’s passage to join the board.')
                : daily.players > 1 ? t('You’re leading. Hold it until midnight UTC.')
                  : <>{tx('Nobody to race yet. {0}', <button type="button" onClick={invite}>{copied ? t('Link copied') : t('Invite a friend')}</button>)}</>}
      </p>
    </section>
  );

  return (
    <div className="game-zone daily-page dr-page">
      <header className="dr-head">
        <h1>{t('Daily challenge')}</h1>
        <span><Flame size={15} aria-hidden="true" /> {user ? t('{0} day streak', daily.streak) : t('Sign in to keep a streak')}</span>
        <span>{t('Next passage in')} <Countdown key={daily.endsInSeconds} seconds={daily.endsInSeconds} /></span>
      </header>

      {showResults ? (
        <div className="dr-results">
          {result && Math.round(myBest) <= Math.round(result.metrics.wpm) && <Confetti pieces={60} />}
          <div className="dr-room"><div className="dr-top">
            <div className="dr-score">
              <p className="dr-done-tag"><Check size={16} aria-hidden="true" /> {t('Done for today{0}', daily.you && t(', {0} place', ordinal(daily.you.rank)))}</p>
              <p className="dr-wpm">{tx('{0} WPM', <strong><CountUp value={Math.round(score)} run /></strong>)}</p>
              <p className="dr-facts">
                {gain > 0 ? <span>{tx('{0} than yesterday', <b className="dr-gain">{t('{0} faster', gain)}</b>)}</span>
                  : yesterday ? <span>{change === 0 ? t('Level with yesterday') : <>{tx('Yesterday {0}', <b>{Math.round(yesterday)}</b>)}</>}</span> : null}
                {accuracy !== null && <span>{tx('{0} accuracy', <b>{Math.round(accuracy)}%</b>)}</span>}
                {result && Math.round(myBest) > Math.round(result.metrics.wpm) && <span>{tx('Best today {0}', <b>{Math.round(myBest)}</b>)}</span>}
              </p>
              <div className="dr-actions">
                <button type="button" className="primary-button" onClick={retry}><RotateCcw size={15} /> {t('Beat {0}', Math.round(myBest))}</button>
                {result && <button type="button" className="secondary-button" onClick={() => setSharing(true)}><Swords size={15} /> {t('Challenge a friend')}</button>}
                <Link to="/" className="secondary-button">{t('Speed test')} <ArrowRight size={15} /></Link>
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
                <p>{tx('{0} today’s passage · {1} words', <strong>{dayText(daily.date, { month: 'short', day: 'numeric' })}</strong>, daily.passage.split(/\s+/).length)}</p>
                <p>{pace ? <>{tx('{0} {1} · beat it', pace.label === 'yesterday' ? t('Yesterday') : t('Your best'), <b>{Math.round(pace.wpm)}</b>)}</> : t('One passage, the same for everyone')}</p>
              </div>
            )}
          />
          {retrying && <button type="button" className="dr-link" onClick={() => setRetrying(false)}>{t('Back to your result')}</button>}
          <div className="dr-room"><div className="dr-top">
            <dl className="dr-strip">
              <div><dt>{t('Day streak')}</dt><dd>{user ? daily.streak : '–'}</dd></div>
              <div><dt>{t('Yesterday')}</dt><dd>{yesterday ? <>{Math.round(yesterday)} <small>{t('wpm')}</small></> : '–'}</dd></div>
              <div><dt>{t('Played today')}</dt><dd>{daily.players}</dd></div>
              <div><dt>{t('Bonus')}</dt><dd>{myBest > 0 ? <Check size={24} aria-label={t('Collected')} /> : <>20 <small>{t('XP')}</small></>}</dd></div>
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
