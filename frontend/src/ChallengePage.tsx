import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Flag, RotateCcw, Swords, Trophy } from 'lucide-react';
import { keySound } from './sound';
import { createChallenge, getChallenge, reportChallengeResult, type Account, type Challenge } from './api';
import { useBusy } from './busy';
import { countryFlag } from './countries';
import { addGuestRun } from './guestRuns';
import { notSavedNote, saveRun } from './unsavedRuns';
import { calculateKeyStats } from './keyStats';
import { calculateMetrics } from './metrics';
import { PageSkeleton } from './Loading';
import RaceCar from './RaceCar';
import { PlaceBadge } from './RaceRecord';
import { addSample, ghostProgress, type Sample } from './recording';
import { ShareDialog } from './pages';

type Phase = 'intro' | 'countdown' | 'racing' | 'done';

export default function ChallengePage({ code, user, token, onSaved }: { code: string; user: Account | null; token: string; onSaved: () => void }) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<Phase>('intro');
  useBusy(phase === 'countdown' || phase === 'racing' ? 'race' : null);
  const [typed, setTyped] = useState('');
  const [countdownEnd, setCountdownEnd] = useState(0);
  const [startAt, setStartAt] = useState(0);
  const [finishedAt, setFinishedAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [stats, setStats] = useState<{ plays: number; beaten: number } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [saveNote, setSaveNote] = useState('');
  const samples = useRef<Sample[]>([]);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const stop = new AbortController();
    getChallenge(code, stop.signal).then(({ challenge: loaded }) => { if (!stop.signal.aborted) setChallenge(loaded); }).catch((reason) => { if (!stop.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not load this challenge.'); });
    return () => stop.abort();
  }, [code]);

  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'racing') return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (phase === 'countdown' && time >= countdownEnd) {
        setStartAt(countdownEnd);
        setPhase('racing');
      }
    }, 40);
    return () => window.clearInterval(timer);
  }, [phase, countdownEnd]);

  useEffect(() => { if (phase === 'racing') input.current?.focus({ preventScroll: true }); }, [phase]);

  function start() {
    samples.current = [];
    setTyped('');
    setFinishedAt(0);
    setSaveNote('');
    const time = Date.now();
    setNow(time);
    setCountdownEnd(time + 3000);
    setPhase('countdown');
  }

  useEffect(() => {
    if (!challenge || (phase !== 'intro' && phase !== 'done') || sharing) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Enter' && event.target === document.body) start(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const passage = challenge?.passage ?? '';
  const elapsedMs = phase === 'done' ? finishedAt - startAt : phase === 'racing' ? now - startAt : 0;
  const ghostChars = challenge ? ghostProgress(challenge.timeline, elapsedMs) : 0;
  const metrics = useMemo(() => calculateMetrics(passage, typed, Math.max(1, elapsedMs / 1000)), [passage, typed, elapsedMs]);
  const won = phase === 'done' && challenge ? elapsedMs < challenge.durationMs : false;
  const margin = challenge ? Math.abs(challenge.durationMs - elapsedMs) / 1000 : 0;
  const firstName = challenge?.name.split(' ')[0] ?? 'They';

  function handleTyping(event: FormEvent<HTMLTextAreaElement>) {
    if (phase !== 'racing' || !challenge) return;
    const next = event.currentTarget.value.slice(0, passage.length);
    const time = Date.now();
    keySound(passage, typed, next);
    setTyped(next);
    addSample(samples.current, time - startAt, next.length);
    if (next.length >= passage.length) finish(time, next);
  }

  function finish(time: number, finalText: string) {
    if (!challenge) return;
    setFinishedAt(time);
    setNow(time);
    setPhase('done');
    const youWon = time - startAt < challenge.durationMs;
    reportChallengeResult(challenge.code, youWon).then(setStats).catch(() => undefined);
    const result = calculateMetrics(passage, finalText, (time - startAt) / 1000);
    const record = {
      lessonId: 'challenge',
      sentence: passage,
      mode: 'race' as const,
      difficulty: 'medium' as const,
      timeLimitSeconds: 0 as const,
      wordCount: 0,
      quoteLength: 'short' as const,
      includePunctuation: true,
      includeNumbers: false,
      wpm: result.wpm,
      accuracy: result.accuracy,
      mistakes: result.mistakes,
      durationSeconds: Math.max(1, Math.round((time - startAt) / 1000)),
      keyStats: calculateKeyStats(passage, finalText),
      racePlace: youWon ? 1 : 2,
      raceSize: 2,
    };
    if (!token) { addGuestRun(record); onSaved(); return; }
    saveRun(token, record).then(({ session }) => { setSaveNote(`Saved to your progress. +${session.xpEarned ?? 0} XP`); onSaved(); }).catch((reason) => setSaveNote(notSavedNote(reason)));
  }

  if (error) {
    return (
      <div className="game-zone challenge-page">
        <section className="lobby-record lobby-record-empty"><Swords size={20} /><div><strong>{error}</strong><span>The link may be mistyped. You can still race other typists online.</span></div><Link to="/game-zone" className="secondary-button">Race online</Link></section>
      </div>
    );
  }
  if (!challenge) return <div className="game-zone challenge-page"><PageSkeleton shape="race" label="Loading the challenge" /></div>;

  const wordStart = passage.lastIndexOf(' ', typed.length - 1) + 1;
  const nextSpace = passage.indexOf(' ', wordStart);
  const wordEnd = nextSpace === -1 ? passage.length : nextSpace;
  const lanes = [
    { id: 'you', name: user?.name ?? 'You', you: true, progress: typed.length / passage.length, wpm: phase === 'intro' ? null : Math.round(metrics.wpm) },
    { id: 'ghost', name: challenge.name, you: false, progress: ghostChars / passage.length, wpm: challenge.wpm },
  ];

  return (
    <div className="game-zone race-view challenge-page">
      <div className="race-heading challenge-heading">
        <div>
          <p className="challenge-kicker"><Swords size={14} /> Challenge from {challenge.country ? `${countryFlag(challenge.country)} ` : ''}{challenge.username ? <Link to={`/u/${challenge.username}`}>{challenge.name}</Link> : challenge.name}</p>
          <h2>
            {phase === 'intro' && <>Can you beat <span>{challenge.wpm} WPM</span>?</>}
            {phase === 'countdown' && 'Get ready…'}
            {phase === 'racing' && 'Go! Type the text below.'}
            {phase === 'done' && (won ? `You beat ${firstName}!` : `${firstName} wins this one.`)}
          </h2>
        </div>
        {phase === 'countdown' && <strong className="race-countdown" role="timer" aria-live="assertive">{Math.max(1, Math.ceil((countdownEnd - now) / 1000))}</strong>}
      </div>

      <section className="race-board" aria-label="Challenge race">
        <div className="race-lanes">
          {lanes.map((lane, index) => (
            <div className={`lane ${lane.you ? 'lane-you' : ''}`} key={lane.id}>
              <div className="lane-road">
                <div className="lane-racer" style={{ left: `calc((100% - var(--racer-width)) * ${Math.min(1, lane.progress)})` }}>
                  <span className="lane-name">{lane.name}<small>{lane.you ? '(you)' : '(ghost)'}</small></span>
                  <RaceCar color={lane.you ? 'var(--fill)' : index === 1 ? '#8f8f9a' : '#5b8def'} />
                </div>
              </div>
              <div className="lane-result"><span>{lane.progress >= 1 ? 'Finished' : ' '}</span><strong>{lane.wpm === null ? '–' : `${lane.wpm} WPM`}</strong></div>
            </div>
          ))}
        </div>

        {phase === 'intro' && (
          <div className="challenge-intro">
            <p>{challenge.name} typed this passage at <strong>{challenge.wpm} WPM</strong> with {challenge.accuracy}% accuracy. Race their ghost car on the same text.{challenge.plays > 0 && ` ${challenge.plays} ${challenge.plays === 1 ? 'person has' : 'people have'} tried, ${challenge.beaten} won.`}</p>
            <div className="lobby-cta">
              <button className="primary-button lobby-join" onClick={start}>Start the race <ArrowRight size={18} /></button>
              <span className="lobby-hint">or press <kbd>Enter</kbd></span>
            </div>
          </div>
        )}

        {phase === 'done' && (
          <div className={`race-result ${won ? 'race-result-win' : ''}`}>
            <PlaceBadge place={won ? 1 : 2} large />
            <div className="race-result-copy">
              <strong>{won ? `Faster by ${margin.toFixed(1)}s. Now send it back!` : `${margin.toFixed(1)}s behind. One more go?`}</strong>
              <span>{saveNote || (token ? 'Saving your result…' : 'Sign up free to keep this result and climb the leaderboards.')}{stats && ` · ${stats.plays} ${stats.plays === 1 ? 'try' : 'tries'}, ${stats.beaten} beat ${firstName}`}</span>
            </div>
            <dl className="race-result-stats">
              <div><dt>Speed</dt><dd>{Math.round(metrics.wpm)}<small>WPM</small></dd></div>
              <div><dt>Accuracy</dt><dd>{metrics.accuracy}<small>%</small></dd></div>
              <div><dt>Time</dt><dd>{(elapsedMs / 1000).toFixed(1)}<small>s</small></dd></div>
            </dl>
            <div className="race-result-actions">
              <button className="primary-button" onClick={() => setSharing(true)}><Trophy size={15} /> Challenge your friends</button>
              <button className="secondary-button" onClick={start}><RotateCcw size={15} /> Rematch</button>
              {!token ? <Link to="/signup" className="lobby-record-link">Sign up to save <ArrowRight size={14} /></Link> : <Link to="/game-zone" className="lobby-record-link">Race online <ArrowRight size={14} /></Link>}
            </div>
          </div>
        )}

        <div className={`race-prompt ${phase === 'done' ? 'race-prompt-finished' : ''}`} onClick={() => input.current?.focus()}>
          {Array.from(passage).map((character, index) => {
            const typedCharacter = typed[index];
            const state = typedCharacter === undefined ? (index === typed.length && phase === 'racing' ? ' race-char-current' : '') : typedCharacter === character ? ' race-char-correct' : ' race-char-wrong';
            const inWord = phase === 'racing' && index >= wordStart && index < wordEnd;
            return <span className={`race-char${state}${inWord ? ' race-char-word' : ''}`} key={index}>{character}</span>;
          })}
          <textarea ref={input} className="typing-input" value={typed} onChange={handleTyping} aria-label="Type the challenge text" autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} disabled={phase !== 'racing'} rows={1} />
          {phase === 'racing' && <span className="race-type-hint"><Flag size={12} /> Finish before the ghost car to win.</span>}
        </div>
      </section>

      {sharing && (
        <ShareDialog
          name={user?.name ?? 'A KeyRush typist'}
          country={user?.country ?? null}
          wpm={metrics.wpm}
          accuracy={metrics.accuracy}
          label={won ? `Beat ${firstName}'s challenge` : 'KeyRush challenge'}
          token={token}
          createLink={async () => {
            const { challenge: created } = await createChallenge(token, { name: user?.name, source: 'challenge', passage, wpm: metrics.wpm, accuracy: metrics.accuracy, timeline: [[0, 0], ...samples.current] });
            return `${window.location.origin}/challenge/${created.code}`;
          }}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}
