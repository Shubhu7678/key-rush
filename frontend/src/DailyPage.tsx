import { useCallback, useEffect, useState } from 'react';
import ErrorState from './ErrorState';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Clock3, Crown, Flame, RotateCcw, Sparkles, Swords, Trophy, Users, X } from 'lucide-react';
import { createChallenge, getDaily, saveSession, type Account, type DailyChallenge } from './api';
import { countryFlag } from './countries';
import { addGuestRun, guestBest } from './guestRuns';
import { Confetti } from './LessonResults';
import { calculateKeyStats } from './keyStats';
import { PageSkeleton } from './Loading';
import { ordinal } from './RaceRecord';
import ShareDialog from './ShareDialog';
import TypingRun, { type RunResult } from './TypingRun';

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
  const [playing, setPlaying] = useState(false);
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
  const speeds = week.flatMap((day) => day.wpm ? [day.wpm] : []);
  const topSpeed = Math.max(...speeds, 1);
  const myBest = daily.you?.wpm ?? (user ? 0 : guestBest((run) => run.dailyDate === daily.date));
  const date = dayLabel(daily.date, { weekday: 'long', day: 'numeric', month: 'long' });
  const podium = [daily.rows[1], daily.rows[0], daily.rows[2]];
  const rest = daily.rows.slice(3);
  // The speed that moves you up one place.
  const nextUp = daily.you && daily.you.rank > 1 ? daily.rows[daily.you.rank - 2] : null;

  function finish(run: RunResult) {
    if (!daily) return;
    setResult(run);
    setPlaying(false);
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

  function play() {
    setResult(null);
    setNote('');
    setAttempt((value) => value + 1);
    setPlaying(true);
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

  return (
    <div className="game-zone daily-page dc">
      <header className="dc-head">
        <span className="dc-date" aria-hidden="true"><small>{dayLabel(daily.date, { month: 'short' })}</small><strong>{dayLabel(daily.date, { day: 'numeric' })}</strong></span>
        <div>
          <h1>Daily challenge</h1>
          <p>{date}. One passage, the same for everyone.</p>
        </div>
        <dl className="dc-meta">
          <div><dt><Clock3 size={13} aria-hidden="true" /> Next in</dt><dd><Countdown key={daily.endsInSeconds} seconds={daily.endsInSeconds} /></dd></div>
          <div><dt><Users size={13} aria-hidden="true" /> Today</dt><dd>{daily.players} {daily.players === 1 ? 'typist' : 'typists'}</dd></div>
          <div className={daily.streak ? 'dc-hot' : ''}><dt><Flame size={13} aria-hidden="true" /> Streak</dt><dd>{user ? `${daily.streak} ${daily.streak === 1 ? 'day' : 'days'}` : '–'}</dd></div>
        </dl>
      </header>

      <div className="dc-grid">
        <div className="dc-main">
          <section className="pg-card dc-play">
            {playing ? (
              <>
                <div className="dc-play-head">
                  <span className="dc-tag dc-tag-live">Typing…</span>
                  <button type="button" className="dc-cancel" onClick={() => setPlaying(false)}><X size={14} /> Cancel</button>
                </div>
                <TypingRun key={attempt} passage={daily.passage} onFinish={finish} />
              </>
            ) : result ? (
              <div className="dc-done">
                {Math.round(myBest) <= Math.round(result.metrics.wpm) && <Confetti pieces={60} />}
                <p className="start-eyebrow">{daily.you ? `You’re ${ordinal(daily.you.rank)} today` : 'Today’s attempt'}</p>
                <div className="run-score-wpm"><strong>{Math.round(result.metrics.wpm)}</strong><span>WPM</span></div>
                <p className="start-sub">{result.metrics.accuracy}% accuracy in {result.seconds}s{Math.round(myBest) > Math.round(result.metrics.wpm) ? `. Your best today is ${Math.round(myBest)} WPM.` : '. That’s your best today!'}</p>
                <p className="pg-muted">{note}</p>
                <div className="start-next">
                  <button className="primary-button start-go" onClick={play}><RotateCcw size={15} /> Try to beat it</button>
                  <button className="secondary-button" onClick={() => setSharing(true)}><Swords size={15} /> Challenge a friend</button>
                  <button className="secondary-button" onClick={() => setResult(null)}>Close</button>
                  {!user && <Link to="/signup" className="secondary-button">Join the leaderboard <ArrowRight size={14} /></Link>}
                </div>
              </div>
            ) : (
              <>
                <div className="dc-play-head">
                  <span className={myBest > 0 ? 'dc-tag dc-tag-done' : 'dc-tag'}>{myBest > 0 ? <><Check size={13} /> Completed today</> : 'Not played yet'}</span>
                  <span className="dc-bonus"><Sparkles size={13} aria-hidden="true" /> {myBest > 0 ? 'Bonus collected' : '+20 XP for your first finish'}</span>
                </div>
                <p className="dc-passage">{daily.passage}</p>
                <div className="dc-play-foot">
                  {myBest > 0 && (
                    <dl className="dc-mine">
                      <div><dt>Your best</dt><dd>{Math.round(myBest)}<small>WPM</small></dd></div>
                      {daily.you && <div><dt>Rank</dt><dd>{ordinal(daily.you.rank)}</dd></div>}
                    </dl>
                  )}
                  <button className="primary-button start-go dc-go" onClick={play}>{myBest > 0 ? 'Try to beat it' : 'Play today’s challenge'} <ArrowRight size={16} /></button>
                </div>
              </>
            )}
          </section>

          {week.length > 0 && (
            <section className="pg-card" aria-labelledby="dc-week">
              <div className="pg-card-head">
                <h2 id="dc-week">Your week</h2>
                <span>{speeds.length} of 7 days{speeds.length > 0 && ` · ${Math.round(speeds.reduce((sum, wpm) => sum + wpm, 0) / speeds.length)} WPM average`}</span>
              </div>
              <ol className="dc-week">
                {week.map((day) => {
                  const today = day.date === daily.date;
                  return (
                    <li className={`${day.wpm ? 'dc-day-done' : ''} ${today ? 'dc-day-today' : ''}`} key={day.date}>
                      <div className="dc-bar-area">
                        <strong>{day.wpm ? Math.round(day.wpm) : <span aria-label="Not played">–</span>}</strong>
                        <i aria-hidden="true" style={day.wpm ? { height: `calc((100% - 24px) * ${day.wpm / topSpeed})` } : undefined} />
                      </div>
                      <span className="dc-day-name">{today ? 'Today' : dayLabel(day.date, { weekday: 'short' })}</span>
                      <small>{dayLabel(day.date, { day: 'numeric' })}</small>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
        </div>

        <section className="pg-card dc-board" aria-labelledby="daily-board">
          <div className="pg-card-head"><h2 id="daily-board"><Trophy size={15} aria-hidden="true" /> Today’s leaderboard</h2><span>best attempt each</span></div>
          <ol className="dc-podium">
            {podium.map((row, index) => {
              const place = index === 1 ? 1 : index === 0 ? 2 : 3;
              return (
                <li className={`dc-step dc-step-${place} ${row ? '' : 'dc-step-open'} ${row?.isYou ? 'dc-step-you' : ''}`} key={place}>
                  <span className="dc-face">{place === 1 && <Crown size={16} aria-hidden="true" />}{row ? row.name.trim().charAt(0).toUpperCase() : '?'}</span>
                  <span className="dc-name">{row ? row.username ? <Link to={`/u/${row.username}`}>{row.name}</Link> : row.name : 'Open spot'}</span>
                  <span className="dc-speed">{row ? <>{Math.round(row.wpm)} <small>wpm</small></> : '–'}</span>
                  <span className="dc-block">{place}</span>
                </li>
              );
            })}
          </ol>
          {rest.length > 0 && (
            <ol className="dc-rows" start={4}>
              {rest.map((row) => (
                <li className={row.isYou ? 'dc-row-you' : ''} key={`${row.rank}-${row.username ?? row.name}`}>
                  <span>{row.rank}</span>
                  <span className="dc-name">{row.country && `${countryFlag(row.country)} `}{row.username ? <Link to={`/u/${row.username}`}>{row.name}</Link> : row.name}</span>
                  <small>{Math.round(row.accuracy)}%</small>
                  <strong>{Math.round(row.wpm)}</strong>
                </li>
              ))}
            </ol>
          )}
          <p className="dc-note">
            {!user ? <><Link to="/signup">Create a free account</Link> to appear here.</>
              : nextUp ? <>Type <strong>{Math.floor(nextUp.wpm) + 1} WPM</strong> to pass {nextUp.name.split(' ')[0]}.</>
                : daily.you ? (daily.players > 1 ? 'You’re leading. Hold it until midnight UTC.' : 'You’re first in. Invite a friend to take you on.')
                  : 'Finish the passage to take your place.'}
          </p>
        </section>
      </div>

      {share}
    </div>
  );
}
