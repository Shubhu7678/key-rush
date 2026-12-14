import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, CircleHelp, Clock3, Eye, Flag, LoaderCircle, RotateCcw, Swords, Trophy, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createChallenge, getRace, joinRace, saveSession, updateRaceProgress, type RaceState, type RaceStats } from './api';
import { calculateMetrics } from './metrics';
import { calculateKeyStats } from './keyStats';
import RaceCar from './RaceCar';
import { MatchList, ordinal, PlaceBadge, winRate } from './RaceRecord';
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
  // Local clock, not the server's: the recording only needs time since this player could start typing.
  const raceStartLocal = useRef(0);
  const raceSamples = useRef<Sample[]>([]);
  const [sharing, setSharing] = useState(false);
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

  useEffect(() => {
    if (isRunning) inputRef.current?.focus({ preventScroll: true });
  }, [isRunning]);

  useEffect(() => {
    if (!race || race.status === 'finished') return;
    let cancelled = false;
    const poll = async () => {
      try {
        const result = await getRace(race.id);
        if (!cancelled) setRace(result.race);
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
      updateRaceProgress(race.id, playerId, typedText)
        .then(({ race: updated }) => setRace(updated))
        .catch((reason) => setError(reason instanceof Error ? reason.message : 'Progress update failed.'));
    }, 90);
    return () => window.clearTimeout(timeout);
  }, [typedText, race?.id, race?.status, playerId]);

  useEffect(() => {
    if (!race || !ownRacer?.finishedAt || !token || savedRaceId.current === race.id) return;
    savedRaceId.current = race.id;
    saveSession(token, {
      lessonId: 'game-zone',
      sentence: race.sentence,
      mode: 'race',
      difficulty: 'medium',
      timeLimitSeconds: 0,
      wordCount: 0,
      quoteLength: 'short',
      includePunctuation: true,
      includeNumbers: false,
      wpm: ownRacer.wpm,
      accuracy: metrics.accuracy,
      mistakes: ownRacer.mistakes,
      durationSeconds: race.startedAt ? Math.max(1, Math.floor((ownRacer.finishedAt - race.startedAt) / 1000)) : 0,
      keyStats: calculateKeyStats(race.sentence, typedText),
      racePlace: placeOf(playerId),
      raceSize: race.racers.length,
    }).then(({ session }) => {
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
    setTypedText(next);
    addSample(raceSamples.current, Date.now() - raceStartLocal.current, next.length);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape') inputRef.current?.blur();
  }

  if (!race) {
    const hasRecord = Boolean(token && raceStats && raceStats.races > 0);
    return (
      <div className="game-zone lobby">
        <div className="game-zone-topline">
          <button className="race-back" onClick={onExit}><ArrowLeft size={15} /> Back to practice</button>
          <span className="arena-live"><span /> Matchmaking open</span>
        </div>

        <section className="lobby-hero">
          <div className="lobby-copy">
            <h2>Race to the finish.</h2>
            <p>Everyone types the same passage. Your car moves with every correct letter, and the first one across the line wins. If nobody else is online, bots join within a few seconds.</p>
            <div className="lobby-cta">
              <button className="primary-button lobby-join" onClick={findRace} disabled={lobbyState === 'searching'}>
                {lobbyState === 'searching' ? <><LoaderCircle className="spin-icon" size={18} /> Finding racers…</> : <>Find a race <ArrowRight size={18} /></>}
              </button>
              <span className="lobby-hint">or press <kbd>Enter</kbd></span>
            </div>
            {lobbyState === 'error' && <p className="arena-error" role="alert">{error}</p>}
          </div>
          <div className="lobby-track" aria-hidden="true">
            {['var(--fill)', ...RIVAL_COLORS].map((color, lane) => (
              <div className="lobby-lane" key={color}>
                <span className="lobby-car" style={{ animationDelay: `${lane * -1.7}s`, animationDuration: `${7 + lane * 1.3}s` }}><RaceCar color={color} /></span>
              </div>
            ))}
            <span className="lobby-finish" />
          </div>
        </section>

        <section className="lobby-record" aria-label="Your race record">
          {hasRecord && raceStats ? (
            <>
              <div className="lobby-record-head">
                <h3>Your race record</h3>
                <Link to="/stats" className="lobby-record-link">All matches <ArrowRight size={14} /></Link>
              </div>
              <div className="lobby-record-tiles">
                <div className="lobby-tile lobby-tile-wins"><Trophy size={18} /><strong>{raceStats.wins}</strong><span>{raceStats.wins === 1 ? 'win' : 'wins'}</span></div>
                <div className="lobby-tile"><strong>{raceStats.races}</strong><span>races</span></div>
                <div className="lobby-tile"><strong>{winRate(raceStats)}%</strong><span>win rate</span></div>
                <div className="lobby-tile"><strong>{Math.round(raceStats.bestWpm)}</strong><span>best WPM</span></div>
              </div>
              <MatchList matches={raceStats.recent} limit={3} />
            </>
          ) : (
            <div className="lobby-record-empty">
              <Trophy size={20} />
              <div>
                <strong>{token ? 'Your first win is one race away.' : 'Sign in to keep your wins.'}</strong>
                <span>{token ? 'Wins, places and every match you play will show up here and in My progress.' : 'You can race as a guest, but only signed-in racers get a win record and match history.'}</span>
              </div>
              {!token && <Link to="/login" className="secondary-button">Sign in</Link>}
            </div>
          )}
        </section>

        <ol className="lobby-steps">
          <li><span><Eye size={16} /></span><div><strong>Read ahead</strong><p>The text appears with a 5-second countdown before anyone can type.</p></div></li>
          <li><span><Zap size={16} /></span><div><strong>Type it exactly</strong><p>Only correct letters move your car forward, so accuracy counts.</p></div></li>
          <li><span><Flag size={16} /></span><div><strong>Cross the line</strong><p>Win for +15 bonus XP, or finish 2nd for +5.</p></div></li>
        </ol>
      </div>
    );
  }

  return (
    <div className="game-zone race-view">
      <div className="race-topline">
        <button className="race-back" onClick={leaveRace}><ArrowLeft size={15} /> Leave race</button>
        <span className={`race-status ${race.status}`}><span />{race.status === 'waiting' ? 'Finding opponents' : isCountdown ? 'Get ready' : isFinished ? 'Race complete' : 'Race live'}</span>
        <span className="race-elapsed"><Clock3 size={13} /> {formatRaceTime(elapsedSeconds)}</span>
      </div>
      {race.status === 'waiting' ? (
        <section className="matchmaking-wait">
          <span className="matchmaking-spinner"><LoaderCircle size={23} /></span>
          <span className="eyebrow">MATCHMAKING</span>
          <h2>Finding your grid.</h2>
          <p>We’re looking for other typists. Guest racers join automatically if the lobby is quiet.</p>
          <div className="waiting-roster">{race.racers.map((racer) => <span className="waiting-avatar" key={racer.id}>{racer.name.slice(0, 1).toUpperCase()}</span>)}<span className="waiting-open">+ open seats</span></div>
          {error && <p className="arena-error" role="alert">{error}</p>}
          <button className="secondary-button" onClick={leaveRace}>Cancel search</button>
        </section>
      ) : (
        <>
          <div className="race-heading">
            <h2>{hasFinished ? ownPlace === 1 ? 'You won the race!' : `You finished ${ordinal(ownPlace)}!` : isFinished ? 'Race over.' : isCountdown ? 'Read the text. The race is about to start.' : 'Go! Type the text below.'}</h2>
            {isCountdown && <strong className="race-countdown" role="timer" aria-live="assertive">{race.countdownSeconds}</strong>}
          </div>
          {error && <p className="arena-error" role="alert">{error}</p>}
          <section className="race-board" aria-label="Multiplayer typing race">
            <div className="race-lanes">
              {lanes.map((racer, index) => {
                const isYou = racer.id === playerId;
                const progress = Math.min(1, racer.progress / race.sentence.length);
                return (
                  <div className={`lane ${isYou ? 'lane-you' : ''}`} key={racer.id}>
                    <div className="lane-road">
                      <div className="lane-racer" style={{ left: `calc((100% - var(--racer-width)) * ${progress})` }}>
                        <span className="lane-name">{racer.name}{isYou && <small>(you)</small>}{racer.isBot && <small>(bot)</small>}</span>
                        <RaceCar color={isYou ? 'var(--fill)' : RIVAL_COLORS[(index - 1) % RIVAL_COLORS.length]} />
                      </div>
                    </div>
                    <div className="lane-result">
                      <span>{racer.finishedAt ? `${ordinal(placeOf(racer.id))} place` : '\u00a0'}</span>
                      <strong>{racer.wpm} WPM</strong>
                    </div>
                  </div>
                );
              })}
            </div>
            {hasFinished && (
              <div className={`race-result ${ownPlace === 1 ? 'race-result-win' : ''}`}>
                <PlaceBadge place={ownPlace} large />
                <div className="race-result-copy">
                  <strong>{ownPlace === 1 ? `First of ${race.racers.length}. Nice driving!` : `${ordinal(ownPlace)} of ${race.racers.length}${ownPlace <= 3 ? ', on the podium' : ''}.`}</strong>
                  <span>{saveNotice || (!token ? 'Sign in to save this result and earn XP.' : 'Saving your result…')}</span>
                </div>
                <dl className="race-result-stats">
                  <div><dt>Speed</dt><dd>{ownRacer?.wpm ?? 0}<small>WPM</small></dd></div>
                  <div><dt>Accuracy</dt><dd>{metrics.accuracy}<small>%</small></dd></div>
                  <div><dt>Mistakes</dt><dd>{ownRacer?.mistakes ?? 0}</dd></div>
                  {raceXp !== null && <div><dt>Earned</dt><dd>+{raceXp}<small>XP</small></dd></div>}
                </dl>
                <div className="race-result-actions">
                  <button className="primary-button" onClick={findRace}>Race again <RotateCcw size={15} /></button>
                  <button className="secondary-button" onClick={() => setSharing(true)}><Swords size={15} /> Challenge a friend</button>
                  <span className="lobby-hint">or press <kbd>Enter</kbd></span>
                  {token && <Link to="/stats" className="lobby-record-link">My matches <ArrowRight size={14} /></Link>}
                </div>
              </div>
            )}
            <div className={`race-prompt ${isFinished ? 'race-prompt-finished' : ''}`} onClick={() => inputRef.current?.focus()}>
              {Array.from(race.sentence).map((character, index) => {
                const typed = typedText[index];
                const state = typed === undefined ? index === typedText.length && !isFinished && !hasFinished ? ' race-char-current' : '' : typed === character ? ' race-char-correct' : ' race-char-wrong';
                const inWord = !isFinished && !hasFinished && index >= wordStart && index < wordEnd;
                return <span className={`race-char${state}${inWord ? ' race-char-word' : ''}`} key={`race-char-${index}`}>{character}</span>;
              })}
              <textarea ref={inputRef} className="typing-input" value={typedText} onChange={handleTyping} onKeyDown={handleKeyDown} aria-label="Type to race" autoCapitalize="off" autoComplete="off" autoCorrect="off" spellCheck={false} disabled={!isRunning || Boolean(ownRacer?.finishedAt)} rows={1} />
              {!hasFinished && !isFinished && <span className="race-type-hint">{isCountdown ? 'Get your fingers on the home keys' : 'Just start typing. Click the text if nothing happens.'}</span>}
            </div>
          </section>
          {!isFinished && !hasFinished && <div className="race-footer"><span><CircleHelp size={14} /> Your progress syncs live for every racer.</span><span>{race.racers.filter((racer) => !racer.isBot).length} human racer{race.racers.filter((racer) => !racer.isBot).length === 1 ? '' : 's'} in this heat</span></div>}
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