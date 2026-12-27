import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, Clock3, Eye, Flag, LoaderCircle, RotateCcw, Swords, Trophy, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { keySound } from './sound';
import { createChallenge, getRace, joinRace, saveSession, updateRaceProgress, type RaceState, type RaceStats } from './api';
import { calculateMetrics } from './metrics';
import { calculateKeyStats } from './keyStats';
import RaceCar from './RaceCar';
import { Confetti } from './LessonResults';
import { addGuestRun } from './guestRuns';
import { describeMatch, formatWhen, ordinal, PlaceBadge, winRate } from './RaceRecord';
import { addSample, buildChallengeRun, type Sample } from './recording';
import ShareDialog from './ShareDialog';

interface GameZoneProps {
  playerName: string;
  token: string;
  country: string | null;
  raceStats: RaceStats | null;
  onExit: () => void;
  onRaceSaved: () => void;
}

type LobbyState = 'idle' | 'searching' | 'error';

const RIVAL_COLORS = ['#c8a26a', '#f0713a', '#5b8def'];
// Matches the server: after this long, bots take the empty lanes.
const BOTS_JOIN_AFTER = 7;

export default function GameZone({ playerName, token, country, raceStats, onExit, onRaceSaved }: GameZoneProps) {
  const [lobbyState, setLobbyState] = useState<LobbyState>('idle');
  const [race, setRace] = useState<RaceState | null>(null);
  const [playerId, setPlayerId] = useState('');
  const [typedText, setTypedText] = useState('');
  const [error, setError] = useState('');
  const [raceXp, setRaceXp] = useState<number | null>(null);
  const [saveNotice, setSaveNotice] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const savedRaceId = useRef('');
  const progressSent = useRef(0);
  const promptRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLSpanElement>(null);
  const caretIdle = useRef(0);
  const [inputFocused, setInputFocused] = useState(false);
  const progressShown = useRef(0);
  // Local clock, not the server's: the recording only needs time since this player could start typing.
  const raceStartLocal = useRef(0);
  const raceSamples = useRef<Sample[]>([]);
  const [sharing, setSharing] = useState(false);
  const [waited, setWaited] = useState(0);
  const ownRacer = race?.racers.find((racer) => racer.id === playerId);
  const isRunning = race?.status === 'racing';
  const isFinished = race?.status === 'finished';
  const elapsedSeconds = race?.elapsedSeconds ?? 0;
  const metrics = useMemo(
    () => calculateMetrics(race?.sentence ?? '', typedText, elapsedSeconds),
    [race?.sentence, typedText, elapsedSeconds],
  );
  const standings = [...(race?.racers ?? [])].sort((left, right) => {
    if (left.finishedAt && right.finishedAt) return left.finishedAt - right.finishedAt || right.wpm - left.wpm;
    if (left.finishedAt) return -1;
    if (right.finishedAt) return 1;
    return right.progress - left.progress || right.wpm - left.wpm;
  });
  const placeOf = (racerId: string) => standings.findIndex((racer) => racer.id === racerId) + 1;
  // You stay in the top lane; rivals keep their lanes for the whole race.
  const lanes = ownRacer ? [ownRacer, ...(race?.racers ?? []).filter((racer) => racer.id !== playerId)] : race?.racers ?? [];
  const hasFinished = Boolean(ownRacer?.finishedAt);
  const isCountdown = race?.status === 'countdown';
  const wordStart = race ? race.sentence.lastIndexOf(' ', typedText.length - 1) + 1 : 0;
  const nextSpace = race?.sentence.indexOf(' ', wordStart) ?? -1;
  const wordEnd = nextSpace === -1 ? race?.sentence.length ?? 0 : nextSpace;

  const ownPlace = hasFinished ? placeOf(playerId) : 0;
  const canStartWithEnter = (!race && lobbyState !== 'searching') || hasFinished;

  const isWaiting = race?.status === 'waiting';
  useEffect(() => {
    if (!isWaiting) return;
    setWaited(0);
    const timer = window.setInterval(() => setWaited((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isWaiting]);

  useEffect(() => {
    if (!canStartWithEnter) return;
    function startOnEnter(event: globalThis.KeyboardEvent) {
      if (event.key === 'Enter' && (event.target === document.body || event.target === inputRef.current)) void findRace();
    }
    window.addEventListener('keydown', startOnEnter);
    return () => window.removeEventListener('keydown', startOnEnter);
  });

  useEffect(() => {
    if (isRunning) {
      raceStartLocal.current = Date.now();
      raceSamples.current = [];
    }
  }, [isRunning, race?.id]);

  // One caret for the whole passage, moved with a transform so it glides from letter to letter instead of jumping.
  useLayoutEffect(() => {
    const prompt = promptRef.current;
    const caret = caretRef.current;
    if (!prompt || !caret) return;
    function place() {
      const chars = prompt!.querySelectorAll<HTMLElement>('.race-char');
      const atEnd = typedText.length >= chars.length;
      const target = chars[Math.min(typedText.length, chars.length - 1)];
      if (!target) return;
      const x = target.offsetLeft + (atEnd ? target.offsetWidth : 0);
      caret!.style.transform = `translate(${x}px, ${target.offsetTop}px)`;
      caret!.style.height = `${target.offsetHeight}px`;
    }
    place();
    // Solid while keys are going in; it starts blinking again after a short pause.
    caret.classList.add('rx-caret-moving');
    window.clearTimeout(caretIdle.current);
    caretIdle.current = window.setTimeout(() => caret.classList.remove('rx-caret-moving'), 600);
    // Text reflows when the window changes size, so the caret has to follow it.
    const observer = new ResizeObserver(place);
    observer.observe(prompt);
    return () => observer.disconnect();
  }, [typedText, race?.sentence, hasFinished]);

  useEffect(() => {
    if (isRunning) inputRef.current?.focus({ preventScroll: true });
  }, [isRunning]);

  useEffect(() => {
    if (!race || race.status === 'finished') return;
    let cancelled = false;
    const poll = async () => {
      try {
        const result = await getRace(race.id);
        if (!cancelled) {
          setRace(result.race);
          // A connection blip that has passed should not stay on screen.
          setError('');
        }
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Race connection lost.');
      }
    };
    const interval = window.setInterval(poll, 500);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [race?.id, race?.status]);

  useEffect(() => {
    if (!race || !playerId || race.status !== 'racing') return;
    const timeout = window.setTimeout(() => {
      const sent = ++progressSent.current;
      updateRaceProgress(race.id, playerId, typedText)
        .then(({ race: updated }) => {
          // Answers can come back out of order; an older one would move the car backwards.
          if (sent < progressShown.current) return;
          progressShown.current = sent;
          setRace(updated);
        })
        // The next keystroke or the 500 ms poll catches up, and the poll reports a lost race.
        .catch(() => undefined);
    }, 90);
    return () => window.clearTimeout(timeout);
  }, [typedText, race?.id, race?.status, playerId]);

  useEffect(() => {
    if (!race || !ownRacer?.finishedAt || savedRaceId.current === race.id) return;
    savedRaceId.current = race.id;
    const record = {
      lessonId: 'game-zone',
      sentence: race.sentence,
      mode: 'race' as const,
      difficulty: 'medium' as const,
      timeLimitSeconds: 0 as const,
      wordCount: 0,
      quoteLength: 'short' as const,
      includePunctuation: true,
      includeNumbers: false,
      wpm: ownRacer.wpm,
      accuracy: metrics.accuracy,
      mistakes: ownRacer.mistakes,
      durationSeconds: race.startedAt ? Math.max(1, Math.floor((ownRacer.finishedAt - race.startedAt) / 1000)) : 0,
      keyStats: calculateKeyStats(race.sentence, typedText),
      racePlace: placeOf(playerId),
      raceSize: race.racers.length,
    };
    if (!token) {
      addGuestRun(record);
      setSaveNotice('Saved on this device. Sign up to keep it.');
      return;
    }
    saveSession(token, record).then(({ session }) => {
      setRaceXp(session.xpEarned ?? 0);
      setSaveNotice('Race saved to your stats.');
      onRaceSaved();
    }).catch(() => setSaveNotice('Race complete. Sign in to save your stats.'));
  }, [race, ownRacer, token, metrics.accuracy]);

  async function findRace() {
    setLobbyState('searching');
    setError('');
    setTypedText('');
    setRace(null);
    setPlayerId('');
    setRaceXp(null);
    setSaveNotice('');
    setSharing(false);
    try {
      const result = await joinRace(playerName || 'Guest');
      setPlayerId(result.playerId);
      setRace(result.race);
      setLobbyState('idle');
    } catch (reason) {
      setLobbyState('error');
      setError(reason instanceof Error ? reason.message : 'Could not find a race.');
    }
  }

  function leaveRace() {
    setRace(null);
    setPlayerId('');
    setTypedText('');
    setError('');
    setRaceXp(null);
    setSaveNotice('');
    setLobbyState('idle');
  }

  function handleTyping(event: FormEvent<HTMLTextAreaElement>) {
    if (!race || race.status !== 'racing') return;
    const next = event.currentTarget.value.slice(0, race.sentence.length);
    keySound(race.sentence, typedText, next);
    setTypedText(next);
    addSample(raceSamples.current, Date.now() - raceStartLocal.current, next.length);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape') inputRef.current?.blur();
  }

  if (!race) {
    const hasRecord = Boolean(token && raceStats && raceStats.races > 0);
    const recent = raceStats?.recent.slice(0, 5) ?? [];
    const topSpeed = Math.max(1, ...recent.map((match) => match.wpm));
    return (
      <div className="game-zone lobby">
        <section className="rl-hero">
          <div className="rl-copy">
            <span className="rl-live"><i aria-hidden="true" /> Matchmaking open</span>
            <h1>Race to the <em>finish.</em></h1>
            <p>Same passage for everyone. Every correct letter drives your car, and first across the line wins.</p>
            <div className="lobby-cta">
              <button className="primary-button lobby-join" onClick={findRace} disabled={lobbyState === 'searching'}>
                {lobbyState === 'searching' ? <><LoaderCircle className="spin-icon" size={18} /> Finding racers…</> : <>Find a race <ArrowRight size={18} /></>}
              </button>
              <span className="lobby-hint">or press <kbd>Enter</kbd></span>
            </div>
            {lobbyState === 'error' && <p className="arena-error" role="alert">{error}</p>}
            <button type="button" className="rl-back" onClick={onExit}><ArrowLeft size={13} /> Back to practice</button>
          </div>
          <div className="rl-road" aria-hidden="true">
            {['var(--fill)', ...RIVAL_COLORS].map((color, lane) => (
              <div className="rl-lane" key={color}>
                <span className="rl-car" style={{ animationDelay: `${lane * -2.1}s`, animationDuration: `${6.5 + lane * 1.2}s` }}>
                  <b>{lane === 0 ? 'You' : ['Milo', 'Nova', 'Pip'][lane - 1]}</b>
                  <RaceCar color={color} />
                </span>
              </div>
            ))}
            <span className="rl-finish" />
          </div>
        </section>

        <div className="rl-grid">
          <section className="pg-card rl-record" aria-label="Your race record">
            <div className="pg-card-head">
              <h2>Your race record</h2>
              {hasRecord && <Link to="/stats" className="lobby-record-link">All matches <ArrowRight size={14} /></Link>}
            </div>
            {hasRecord && raceStats ? (
              <>
                {/* Four figures in one row. The win rate only counts races with a saved place, which the tooltip says. */}
                <dl className="rr2-stats">
                  <div className="rr2-rate" title={raceStats.rankedRaces < raceStats.races ? `Based on the ${raceStats.rankedRaces} races with a saved place` : undefined}>
                    <span className="rc-ring" style={{ ['--share' as string]: `${winRate(raceStats) * 3.6}deg` }} aria-hidden="true"><b>{winRate(raceStats)}<small>%</small></b></span>
                    <span><dt>Win rate</dt><dd className="visually-hidden">{winRate(raceStats)}%</dd></span>
                  </div>
                  <div><dt>Wins</dt><dd>{raceStats.wins}<small>of {raceStats.races} {raceStats.races === 1 ? 'race' : 'races'}</small></dd></div>
                  <div><dt>Win streak</dt><dd>{raceStats.currentWinStreak}</dd></div>
                  <div><dt>Best speed</dt><dd>{Math.round(raceStats.bestWpm)}<small>WPM</small></dd></div>
                </dl>
                <ol className="rr2-list">
                  {recent.map((match) => (
                    <li className={match.wpm === topSpeed ? 'rr2-top' : ''} key={match.id}>
                      <span className={`rr2-place ${match.place === 1 ? 'rr2-place-win' : ''}`}>{match.place === 1 && <Trophy size={13} aria-hidden="true" />}{match.place ? ordinal(match.place) : '–'}</span>
                      <span className="rr2-what"><b>{describeMatch(match)}</b><small><time dateTime={match.createdAt}>{formatWhen(match.createdAt)}</time> · {Math.round(match.accuracy)}% accuracy</small></span>
                      <span className="rr2-bar" aria-hidden="true"><i style={{ width: `${(match.wpm / topSpeed) * 100}%` }} /></span>
                      <span className="rr2-speed"><strong>{Math.round(match.wpm)}</strong> WPM</span>
                      <span className="rr2-xp">+{match.xpEarned} XP</span>
                    </li>
                  ))}
                </ol>
              </>
            ) : (
              <div className="lobby-record-empty">
                <Trophy size={20} />
                <div>
                  <strong>{token ? 'Your first win is one race away.' : 'Sign in to keep your wins.'}</strong>
                  <span>{token ? 'Wins, places and every match you play will show up here.' : 'You can race as a guest, but only signed-in racers get a win record and match history.'}</span>
                </div>
                {!token && <Link to="/login" className="secondary-button">Sign in</Link>}
              </div>
            )}
          </section>

          <aside className="rl-side">
            {/* How a race works and what a win is worth, in one card */}
            <section className="pg-card rr2-how" aria-label="How races work">
              <div className="pg-card-head"><h2>How races work</h2></div>
              <ol className="rr2-steps">
                <li><span><Eye size={15} aria-hidden="true" /></span><div><strong>Read ahead</strong><p>The text shows during a 5-second countdown.</p></div></li>
                <li><span><Zap size={15} aria-hidden="true" /></span><div><strong>Type it exactly</strong><p>Only correct letters count toward your speed.</p></div></li>
                <li><span><Flag size={15} aria-hidden="true" /></span><div><strong>Cross the line first</strong><p>No one online? Bots fill the lanes in seconds.</p></div></li>
              </ol>
              <div className="rr2-rewards">
                <p><span><Trophy size={13} aria-hidden="true" />1st place</span><b>+15 XP</b></p>
                <p><span>2nd place</span><b>+5 XP</b></p>
                <Link to="/league" className="lobby-record-link">Race XP counts in your league <ArrowRight size={14} /></Link>
              </div>
            </section>
          </aside>
        </div>
      </div>
    );
  }

  const humans = race.racers.filter((racer) => !racer.isBot).length;
  const otherPeople = humans - 1;
  const bots = race.racers.length - humans;
  const rivalsText = [
    otherPeople ? `${otherPeople} ${otherPeople === 1 ? 'person' : 'people'}` : '',
    bots ? `${bots} ${bots === 1 ? 'bot' : 'bots'}` : '',
  ].filter(Boolean).join(' and ') || 'the clock';
  const colorOf = (racerId: string, index: number) => (racerId === playerId ? 'var(--fill)' : RIVAL_COLORS[(index - 1) % RIVAL_COLORS.length]);
  const statusText = race.status === 'waiting' ? 'Finding opponents' : isCountdown ? 'Get ready' : hasFinished ? 'You finished' : isFinished ? 'Race complete' : 'Race live';

  return (
    <div className="game-zone race-view rx">
      <div className="rx-bar">
        <button className="race-back" onClick={leaveRace}><ArrowLeft size={15} /> Leave race</button>
        <span className={`rx-status rx-status-${hasFinished ? 'finished' : race.status}`}><i aria-hidden="true" />{statusText}</span>
        <span className="rx-clock"><Clock3 size={14} /> {formatRaceTime(race.status === 'waiting' ? waited : elapsedSeconds)}</span>
      </div>

      {race.status === 'waiting' ? (
        <section className="rx-wait" aria-live="polite">
          <div className="rx-wait-head">
            <h1>Lining up your race</h1>
            <p>{waited < BOTS_JOIN_AFTER ? `Looking for other typists. Bots fill the empty lanes in ${BOTS_JOIN_AFTER - waited}s.` : 'Filling the last lanes…'}</p>
            <span className="rx-wait-bar" role="progressbar" aria-label="Time until the race starts" aria-valuemin={0} aria-valuemax={BOTS_JOIN_AFTER} aria-valuenow={Math.min(waited, BOTS_JOIN_AFTER)}><span style={{ animationDuration: `${BOTS_JOIN_AFTER}s` }} /></span>
          </div>
          <ol className="rx-grid-slots">
            {[0, 1, 2, 3].map((slot) => {
              const racer = race.racers[slot];
              return (
                <li className={racer ? 'rx-slot rx-slot-filled' : 'rx-slot'} key={slot}>
                  <small>Lane {slot + 1}</small>
                  <RaceCar color={racer ? colorOf(racer.id, slot) : 'var(--line-strong)'} />
                  <strong>{racer ? racer.id === playerId ? `${racer.name} (you)` : racer.name : 'Searching…'}</strong>
                </li>
              );
            })}
          </ol>
          <p className="rx-tip"><Zap size={14} aria-hidden="true" /> Tip: accuracy wins races. A wrong letter doesn’t move your car.</p>
          {error && <p className="arena-error" role="alert">{error}</p>}
          <button className="secondary-button" onClick={leaveRace}>Cancel search</button>
        </section>
      ) : (
        <>
          {error && <p className="arena-error" role="alert">{error}</p>}
          <section className="rx-track" aria-label="Race track">
            {lanes.map((racer, index) => {
              const isYou = racer.id === playerId;
              const progress = Math.min(1, racer.progress / race.sentence.length);
              return (
                <div className={`rx-lane ${isYou ? 'rx-lane-you' : ''}`} key={racer.id}>
                  <div className="rx-name">
                    <strong>{racer.name}</strong>
                    <small>{isYou ? 'You' : racer.isBot ? 'Bot' : 'Racer'}</small>
                  </div>
                  <div className="rx-road">
                    <span className="rx-trail" style={{ width: `calc((100% - 92px) * ${progress})` }} />
                    <span className="rx-car" style={{ left: `calc((100% - 92px) * ${progress})` }}><RaceCar color={colorOf(racer.id, index)} /></span>
                    <span className="rx-finish" />
                  </div>
                  <div className="rx-score">
                    <strong>{racer.wpm}<small>WPM</small></strong>
                    <span className={racer.finishedAt ? `rx-place rx-place-${placeOf(racer.id)}` : 'rx-percent'}>{racer.finishedAt ? `${ordinal(placeOf(racer.id))} place` : `${Math.round(progress * 100)}%`}</span>
                  </div>
                </div>
              );
            })}
            {isCountdown && <strong className="rx-countdown" role="timer" aria-live="assertive" key={race.countdownSeconds}>{race.countdownSeconds}</strong>}
          </section>

          {hasFinished ? (
            <section className={`rx-result ${ownPlace === 1 ? 'rx-result-win' : ''}`} aria-live="polite">
              {ownPlace === 1 && <Confetti pieces={90} />}
              <div className="rx-result-title">
                <PlaceBadge place={ownPlace} large />
                <div>
                  <h1>{ownPlace === 1 ? 'You won the race!' : `You finished ${ordinal(ownPlace)}`}</h1>
                  <p>{ownPlace === 1 ? `First of ${race.racers.length}. Great driving.` : `${ordinal(ownPlace)} of ${race.racers.length}. One more and it’s yours.`} {saveNotice || (!token ? 'Sign in to save results and earn XP.' : 'Saving your result…')}</p>
                </div>
              </div>
              <dl className="rx-result-stats">
                <div><dt>Speed</dt><dd>{ownRacer?.wpm ?? 0}<small>WPM</small></dd></div>
                <div><dt>Accuracy</dt><dd>{metrics.accuracy}<small>%</small></dd></div>
                <div><dt>Mistakes</dt><dd>{ownRacer?.mistakes ?? 0}</dd></div>
                <div><dt>Earned</dt><dd>{raceXp === null ? '–' : <>+{raceXp}<small>XP</small></>}</dd></div>
              </dl>
              <div className="rx-result-actions">
                <button className="rx-again" onClick={findRace}><RotateCcw size={16} /> Race again <kbd>Enter</kbd></button>
                <button className="secondary-button" onClick={() => setSharing(true)}><Swords size={15} /> Challenge a friend</button>
                {token && <Link to="/stats" className="lobby-record-link">My matches <ArrowRight size={14} /></Link>}
              </div>
            </section>
          ) : (
            <section className="rx-type" aria-label="Race text">
              <div className="rx-type-head">
                {isRunning ? (
                  <p className="rx-live">
                    <span className="rx-live-place"><strong>{ordinal(placeOf(playerId))}</strong> of {race.racers.length}</span>
                    <span><strong>{ownRacer?.wpm ?? 0}</strong> WPM</span>
                    <span><strong>{metrics.accuracy}%</strong> accuracy</span>
                  </p>
                ) : <h2>{isFinished ? 'Time’s up. This race is over.' : `Read ahead. Typing opens in ${race.countdownSeconds}s.`}</h2>}
              </div>
              <div ref={promptRef} className={`race-prompt ${isFinished ? 'race-prompt-finished' : ''} ${isRunning && !inputFocused ? 'race-prompt-paused' : ''}`} onClick={() => inputRef.current?.focus()}>
                {!isFinished && <span ref={caretRef} className="rx-caret" aria-hidden="true" />}
                {Array.from(race.sentence).map((character, index) => {
                  const typed = typedText[index];
                  const state = typed === undefined ? index === typedText.length && !isFinished ? ' race-char-current' : '' : typed === character ? ' race-char-correct' : ' race-char-wrong';
                  const inWord = !isFinished && index >= wordStart && index < wordEnd;
                  return <span className={`race-char${state}${inWord ? ' race-char-word' : ''}`} key={`race-char-${index}`}>{character}</span>;
                })}
                <textarea ref={inputRef} className="typing-input" value={typedText} onChange={handleTyping} onKeyDown={handleKeyDown} onFocus={() => setInputFocused(true)} onBlur={() => setInputFocused(false)} aria-label="Type to race" autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} disabled={!isRunning} rows={1} />
              </div>
              <p className="rx-hint" aria-live="polite">
                {isCountdown ? 'Rest your fingers on the home row: A S D F and J K L ;'
                  : isFinished ? 'Press Enter for a new race.'
                    : !inputFocused ? 'Paused. Click the text to keep typing.'
                      : `Racing ${rivalsText}. Mistakes turn red; backspace to fix them. Esc pauses.`}
              </p>
            </section>
          )}
        </>
      )}
      {sharing && race && ownRacer && (
        <ShareDialog
          name={playerName}
          country={country}
          wpm={ownRacer.wpm}
          accuracy={metrics.accuracy}
          label={`Online race · ${ordinal(ownPlace)} of ${race.racers.length}`}
          token={token}
          createLink={async () => {
            const run = buildChallengeRun(race.sentence, typedText.length, raceSamples.current);
            if (!run) throw new Error('Race too short');
            const { challenge } = await createChallenge(token, { name: playerName, source: 'race', passage: run.passage, wpm: ownRacer.wpm, accuracy: metrics.accuracy, timeline: run.timeline });
            return `${window.location.origin}/challenge/${challenge.code}`;
          }}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}

function formatRaceTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}