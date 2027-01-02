import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Flag, RotateCcw, Swords, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getChallenge, reportChallengeResult, type Account, type Challenge } from '../../api';
import { ShareDialog } from '../../app/pages';
import { PageSkeleton } from '../../components/Loading';
import PassageText from '../../components/PassageText';
import TypingInput from '../../components/TypingInput';
import { useBusy } from '../../lib/busy';
import { countryFlag } from '../../lib/countries';
import { wordFor } from '../../lib/format';
import { addGuestRun } from '../../lib/guestRuns';
import { readTyped } from '../../lib/hindi';
import { calculateKeyStats } from '../../lib/keyStats';
import { calculateMetrics } from '../../lib/metrics';
import { keySound } from '../../lib/sound';
import { notSavedNote, saveRun } from '../../lib/unsavedRuns';
import { addSample, ghostProgress, type Sample } from '../practice/recording';
import RaceCar from './RaceCar';
import { PlaceBadge } from './RaceRecord';
import { createChallengeLink } from './challengeLink';
import { t, tx } from '../../lib/i18n';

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
    getChallenge(code, stop.signal).then(({ challenge: loaded }) => { if (!stop.signal.aborted) setChallenge(loaded); }).catch((reason) => { if (!stop.signal.aborted) setError(reason instanceof Error ? reason.message : t('Could not load this challenge.')); });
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
  const firstName = challenge?.name.split(' ')[0] ?? t('They');

  function handleTyping(event: FormEvent<HTMLTextAreaElement>) {
    if (phase !== 'racing' || !challenge) return;
    const next = readTyped(passage, event.currentTarget.value).slice(0, passage.length);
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
    saveRun(token, record).then(({ session }) => { setSaveNote(t('Saved to your progress. +{0} XP', session.xpEarned ?? 0)); onSaved(); }).catch((reason) => setSaveNote(notSavedNote(reason)));
  }

  if (error) {
    return (
      <div className="game-zone challenge-page">
        <section className="lobby-record lobby-record-empty"><Swords size={20} /><div><strong>{error}</strong><span>{t('The link may be mistyped. You can still race other typists online.')}</span></div><Link to="/game-zone" className="secondary-button">{t('Race online')}</Link></section>
      </div>
    );
  }
  if (!challenge) return <div className="game-zone challenge-page"><PageSkeleton shape="race" label={t('Loading the challenge')} /></div>;

  const lanes = [
    { id: 'you', name: user?.name ?? t('You'), you: true, progress: typed.length / passage.length, wpm: phase === 'intro' ? null : Math.round(metrics.wpm) },
    { id: 'ghost', name: challenge.name, you: false, progress: ghostChars / passage.length, wpm: challenge.wpm },
  ];

  return (
    <div className="game-zone race-view challenge-page">
      <div className="race-heading challenge-heading">
        <div>
          <p className="challenge-kicker"><Swords size={14} /> {tx('Challenge from {0}{1}', challenge.country ? `${countryFlag(challenge.country)} ` : '', challenge.username ? <Link to={`/u/${challenge.username}`}>{challenge.name}</Link> : challenge.name)}</p>
          <h2>
            {phase === 'intro' && <>{tx('Can you beat {0}?', <span>{t('{0} WPM', challenge.wpm)}</span>)}</>}
            {phase === 'countdown' && t('Get ready…')}
            {phase === 'racing' && t('Go! Type the text below.')}
            {phase === 'done' && (won ? t('You beat {0}!', firstName) : t('{0} wins this one.', firstName))}
          </h2>
        </div>
        {phase === 'countdown' && <strong className="race-countdown" role="timer" aria-live="assertive">{Math.max(1, Math.ceil((countdownEnd - now) / 1000))}</strong>}
      </div>

      <section className="race-board" aria-label={t('Challenge race')}>
        <div className="race-lanes">
          {lanes.map((lane, index) => (
            <div className={`lane ${lane.you ? 'lane-you' : ''}`} key={lane.id}>
              <div className="lane-road">
                <div className="lane-racer" style={{ left: `calc((100% - var(--racer-width)) * ${Math.min(1, lane.progress)})` }}>
                  <span className="lane-name">{lane.name}<small>{lane.you ? t('(you)') : t('(ghost)')}</small></span>
                  <RaceCar color={lane.you ? 'var(--fill)' : index === 1 ? '#8f8f9a' : '#5b8def'} />
                </div>
              </div>
              <div className="lane-result"><span>{lane.progress >= 1 ? t('Finished') : ' '}</span><strong>{lane.wpm === null ? '–' : t('{0} WPM', lane.wpm)}</strong></div>
            </div>
          ))}
        </div>

        {phase === 'intro' && (
          <div className="challenge-intro">
            <p>{tx('{0} typed this passage at {1} with {2}% accuracy. Race their ghost car on the same text.{3}', challenge.name, <strong>{t('{0} WPM', challenge.wpm)}</strong>, challenge.accuracy, challenge.plays > 0 && ` ${t('{0} {1} tried, {2} won.', challenge.plays, challenge.plays === 1 ? t('person has') : t('people have'), challenge.beaten)}`)}</p>
            <div className="lobby-cta">
              <button className="primary-button lobby-join" onClick={start}>{t('Start the race')} <ArrowRight size={18} /></button>
              <span className="lobby-hint">{tx('or press {0}', <kbd>{t('Enter')}</kbd>)}</span>
            </div>
          </div>
        )}

        {phase === 'done' && (
          <div className={`race-result ${won ? 'race-result-win' : ''}`}>
            <PlaceBadge place={won ? 1 : 2} large />
            <div className="race-result-copy">
              <strong>{won ? t('Faster by {0}s. Now send it back!', margin.toFixed(1)) : t('{0}s behind. One more go?', margin.toFixed(1))}</strong>
              <span>{saveNote || (token ? t('Saving your result…') : t('Sign up free to keep this result and climb the leaderboards.'))}{stats && ` ${t('· {0} {1}, {2} beat {3}', stats.plays, wordFor(stats.plays, 'try', 'tries'), stats.beaten, firstName)}`}</span>
            </div>
            <dl className="race-result-stats">
              <div><dt>{t('Speed')}</dt><dd>{Math.round(metrics.wpm)}<small>{t('WPM')}</small></dd></div>
              <div><dt>{t('Accuracy')}</dt><dd>{metrics.accuracy}<small>%</small></dd></div>
              <div><dt>{t('Time')}</dt><dd>{(elapsedMs / 1000).toFixed(1)}<small>s</small></dd></div>
            </dl>
            <div className="race-result-actions">
              <button className="primary-button" onClick={() => setSharing(true)}><Trophy size={15} /> {t('Challenge your friends')}</button>
              <button className="secondary-button" onClick={start}><RotateCcw size={15} /> {t('Rematch')}</button>
              {!token ? <Link to="/signup" className="lobby-record-link">{t('Sign up to save')} <ArrowRight size={14} /></Link> : <Link to="/game-zone" className="lobby-record-link">{t('Race online')} <ArrowRight size={14} /></Link>}
            </div>
          </div>
        )}

        <div className={`race-prompt ${phase === 'done' ? 'race-prompt-finished' : ''}`} onClick={() => input.current?.focus()}>
          <PassageText passage={passage} typed={typed} showNext={phase === 'racing'} showWord={phase === 'racing'} />
          <TypingInput ref={input} value={typed} onChange={handleTyping} aria-label={t('Type the challenge text')} disabled={phase !== 'racing'} />
          {phase === 'racing' && <span className="race-type-hint"><Flag size={12} /> {t('Finish before the ghost car to win.')}</span>}
        </div>
      </section>

      {sharing && (
        <ShareDialog
          name={user?.name ?? 'A KeyRush typist'}
          country={user?.country ?? null}
          wpm={metrics.wpm}
          accuracy={metrics.accuracy}
          label={won ? t('Beat {0}\'s challenge', firstName) : t('KeyRush challenge')}
          token={token}
          createLink={() => createChallengeLink(token, { name: user?.name, source: 'challenge', passage, wpm: metrics.wpm, accuracy: metrics.accuracy, timeline: [[0, 0], ...samples.current] })}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}
