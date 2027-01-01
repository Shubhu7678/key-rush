import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, Clock3, Eye, Flag, Flame, LoaderCircle, Repeat, RotateCcw, Swords, Trophy, Users, Zap } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useBusy } from './busy';
import { keySound } from './sound';
import { createChallenge, getRace, joinRace, lookAtRoom, updateRaceProgress, type JoinedRace, type RaceState, type RaceStats } from './api';
import { calculateMetrics } from './metrics';
import { calculateKeyStats } from './keyStats';
import RaceCar from './RaceCar';
import RaceFinish from './RaceFinish';
import { OnlineHere } from './OnlineMenu';
import { addGuestRun, guestPace } from './guestRuns';
import { describeMatch, formatWhen, ordinal, winRate } from './RaceRecord';
import { addSample, buildChallengeRun, type Sample } from './recording';
import { useInvites } from './RaceInvites';
import { ShareDialog } from './pages';
import { keepSeat, readSeat } from './roomSeat';
import { notSavedNote, saveRun } from './unsavedRuns';

interface GameZoneProps {
  playerName: string;
  token: string;
  country: string | null;
  raceStats: RaceStats | null;
  /** Speed across all of a signed-in player's runs, for someone who has not raced yet. */
  averageWpm: number;
  online: number | null;
  /** What today's typing time still needs once the race is counted, or ''. */
  timeNote: string;
  goalReached: boolean;
  onRaceSaved: () => void;
}

type LobbyState = 'idle' | 'searching' | 'error';

const RIVAL_COLORS = ['#c8a26a', '#f0713a', '#5b8def'];
// A room can hold 20. Past this the lanes get thinner, and the text moves above them so it stays on screen.
const FEW_LANES = 5;
// Matches the server: after this long, bots take the empty lanes.
const BOTS_JOIN_AFTER = 7;

export default function GameZone({ playerName, token, country, raceStats, averageWpm, online, timeNote, goalReached, onRaceSaved }: GameZoneProps) {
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
  const lastSentAt = useRef(0);
  /** When an answer to your own typing last brought the race along. */
  const heardAt = useRef(0);
  // Set for a race that belongs to a friends' room, to go back there afterwards.
  const [room, setRoom] = useState('');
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
  useBusy(lobbyState === 'searching' || (race && !isFinished && !hasFinished) ? 'race' : null);
  const wordStart = race ? race.sentence.lastIndexOf(' ', typedText.length - 1) + 1 : 0;
  const nextSpace = race?.sentence.indexOf(' ', wordStart) ?? -1;
  const wordEnd = nextSpace === -1 ? race?.sentence.length ?? 0 : nextSpace;

  const ownPlace = hasFinished ? placeOf(playerId) : 0;
  const canStartWithEnter = (!race && lobbyState !== 'searching') || hasFinished || isFinished;
  const isCrowded = (race?.racers.length ?? 0) > FEW_LANES;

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
      if (event.key === 'Enter' && (event.target === document.body || event.target === inputRef.current)) { if (race && room) leaveRace(); else void findRace(); }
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
    const stop = new AbortController();
    let asking = false;
    const every = isCrowded ? 1000 : 500;
    const poll = async () => {
      // One question at a time, and none while the answers to your own typing already bring the whole race.
      if (asking || Date.now() - heardAt.current < every) return;
      asking = true;
      const askedAt = Date.now();
      try {
        const result = await getRace(race.id, stop.signal);
        // Something newer may have arrived meanwhile; this would move the cars backwards.
        if (!cancelled && heardAt.current <= askedAt) {
          setRace(result.race);
          // A connection blip that has passed should not stay on screen.
          setError('');
        }
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : 'Race connection lost.');
      }
      asking = false;
    };
    const interval = window.setInterval(poll, every);
    return () => {
      cancelled = true;
      stop.abort();
      window.clearInterval(interval);
    };
  }, [race?.id, race?.status, isCrowded]);

  useEffect(() => {
    if (!race || !playerId || race.status !== 'racing') return;
    // Counted from the last report, not from the last key, so fast typing cannot hold it back.
    // With many racers each one reports less often. The last letter always goes out at once.
    const gap = typedText.length >= race.sentence.length ? 0 : isCrowded ? 400 : 100;
    const wait = Math.max(0, gap - (Date.now() - lastSentAt.current));
    const timeout = window.setTimeout(() => {
      lastSentAt.current = Date.now();
      const sent = ++progressSent.current;
      updateRaceProgress(race.id, playerId, typedText)
        .then(({ race: updated }) => {
          // Answers can come back out of order; an older one would move the car backwards.
          if (sent < progressShown.current) return;
          progressShown.current = sent;
          heardAt.current = Date.now();
          setError('');
          setRace(updated);
        })
        // The next keystroke or the 500 ms poll catches up, and the poll reports a lost race.
        .catch(() => undefined);
    }, wait);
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
      onRaceSaved();
      setSaveNotice('Saved on this device. Sign up to keep it.');
      return;
    }
    saveRun(token, record).then(({ session }) => {
      setRaceXp(session.xpEarned ?? 0);
      setSaveNotice('Race saved to your stats.');
      onRaceSaved();
    }).catch((reason) => setSaveNotice(notSavedNote(reason)));
  }, [race, ownRacer, token, metrics.accuracy]);

  // An accepted invite brings its race along. Taken out of the history entry, so going back doesn't reopen it.
  const { state: arrival } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const { invited, room: from } = (arrival ?? {}) as { invited?: JoinedRace; room?: string };
    if (!invited) return;
    clearRace();
    setLobbyState('idle');
    setPlayerId(invited.playerId);
    setRace(invited.race);
    setRoom(from ?? '');
    navigate('/game-zone', { replace: true, state: null });
  }, [arrival, navigate]);

  // Reading the results, a player is still in the room: their seat stays, and the next race takes them along.
  const inRoom = Boolean(room && (hasFinished || isFinished) && !sharing);
  useEffect(() => {
    if (!inRoom) return;
    let stopped = false;
    let asking = false;
    const look = async () => {
      const seat = readSeat(room);
      if (!seat || asking) return;
      asking = true;
      const next = (await lookAtRoom(room, seat.key).catch(() => null))?.room.race;
      asking = false;
      if (stopped || !next || next.id === seat.raced) return;
      keepSeat(room, { ...seat, raced: next.id });
      navigate('/game-zone', { state: { invited: { race: next, playerId: seat.id }, room } });
    };
    void look();
    const timer = window.setInterval(look, 2000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [inRoom, room, navigate]);

  function clearRace() {
    setError('');
    setTypedText('');
    setRace(null);
    setPlayerId('');
    setRaceXp(null);
    setSaveNotice('');
    setSharing(false);
  }

  async function findRace() {
    setLobbyState('searching');
    setRoom('');
    clearRace();
    try {
      const result = await joinRace(playerName || 'Guest', token
        ? { wpm: Math.round(raceStats?.averageWpm || averageWpm), races: raceStats?.races ?? 0 }
        : guestPace(), token);
      setPlayerId(result.playerId);
      setRace(result.race);
      setLobbyState('idle');
    } catch (reason) {
      setLobbyState('error');
      setError(reason instanceof Error ? reason.message : 'Could not find a race.');
    }
  }

  // Someone real, with an account to send the question to. Bots and guests have none.
  const { asking, ask } = useInvites();
  const rival = token && !room ? race?.racers.find((racer) => racer.id !== playerId && !racer.isBot && racer.hasAccount) : undefined;

  function leaveRace() {
    if (room) { navigate(`/room/${room}`); return; }
    clearRace();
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
          <header className="rl-top-line">
            <div>
              <h1>Race to the finish</h1>
              <p>Everyone types the same text. Every correct letter drives your car, and the first across the line wins.</p>
            </div>
            <div className="lobby-cta">
              <span className="lobby-hint">or press <kbd>Enter</kbd></span>
              <button className="primary-button lobby-join" onClick={findRace} disabled={lobbyState === 'searching'}>
                {lobbyState === 'searching' ? <><LoaderCircle className="spin-icon" size={18} /> Finding racers…</> : <>Find a race <ArrowRight size={18} /></>}
              </button>
            </div>
          </header>
          {lobbyState === 'error' && <p className="arena-error" role="alert">{error}</p>}
          <div className="rl-road" aria-hidden="true">
            {['var(--fill)', ...RIVAL_COLORS].map((color, lane) => (
              <div className="rl-lane" key={color}>
                <span className="rl-car">
                  <b>{['You', 'Milo', 'Nova', 'Pip'][lane]}</b>
                  <RaceCar color={color} />
                </span>
              </div>
            ))}
            <span className="rl-finish" />
          </div>
        </section>

        <Link to="/room" className="rl-friends"><Users size={20} aria-hidden="true" /><span><strong>Race with friends</strong><small>Send one link. Up to 20 people, no account needed.</small></span><ArrowRight size={18} aria-hidden="true" /></Link>

        <OnlineHere online={online} token={token} />

        {hasRecord && raceStats ? (
          <>
            {/* The rate counts only races with a saved place, so no total is shown beside it that would not add up. */}
            <dl className="rl-stats" aria-label="Your race record">
              <div><dt>Wins</dt><dd>{raceStats.wins}</dd></div>
              <div title={raceStats.rankedRaces < raceStats.races ? `Based on the ${raceStats.rankedRaces} races with a saved place` : undefined}><dt>Win rate</dt><dd>{raceStats.rankedRaces ? <>{winRate(raceStats)}<small>%</small></> : '–'}</dd></div>
              <div><dt>Win streak</dt><dd><Flame size={20} aria-hidden="true" />{raceStats.currentWinStreak}</dd></div>
              <div><dt>Best speed</dt><dd>{Math.round(raceStats.bestWpm)}<small>WPM</small></dd></div>
            </dl>

            <section className="rl-recent" aria-labelledby="rl-recent-title">
              <header>
                <h2 id="rl-recent-title">Recent races</h2>
                <Link to="/stats?tab=races" className="lobby-record-link">All matches <ArrowRight size={14} /></Link>
              </header>
              <ol>
                {recent.map((match, index) => (
                  <li className={match.wpm === topSpeed ? 'lbt-mine' : ''} style={{ '--share': match.wpm / topSpeed, '--order': index } as CSSProperties} key={match.id}>
                    <span className={`rl-place ${match.place === 1 ? 'rl-place-win' : ''}`} title={describeMatch(match)}>{match.place === 1 && <Trophy size={14} aria-hidden="true" />}{match.place ? ordinal(match.place) : '–'}</span>
                    <time className="rl-when" dateTime={match.createdAt}>{formatWhen(match.createdAt)}</time>
                    <span className="lbt-lane"><i className="lbt-bar" aria-hidden="true" /><span className="lbt-num"><strong>{Math.round(match.wpm)}</strong> wpm</span></span>
                    <span className="lbt-num lbt-extra" title="Accuracy">{Math.round(match.accuracy)}%<span className="visually-hidden"> accuracy</span></span>
                    <span className="lbt-num lbt-extra">+{match.xpEarned} XP</span>
                  </li>
                ))}
              </ol>
            </section>
          </>
        ) : (
          <>
            <section className="rl-new lobby-record-empty" aria-label="Your race record">
              <Trophy size={20} />
              <div>
                <strong>{token ? 'Your first win is one race away.' : 'Sign in to keep your wins.'}</strong>
                <span>{token ? 'Wins, places and every match you play will show up here.' : 'You can race as a guest, but only signed-in racers get a win record and match history.'}</span>
              </div>
              {!token && <Link to="/login" className="secondary-button">Sign in</Link>}
            </section>
            {/* Only someone without a record needs the rules spelled out. */}
            <ol className="rl-steps" aria-label="How races work">
              <li><Eye size={16} aria-hidden="true" /><div><strong>Read ahead</strong><p>The text shows during a 5-second countdown.</p></div></li>
              <li><Zap size={16} aria-hidden="true" /><div><strong>Type it exactly</strong><p>Only correct letters count toward your speed.</p></div></li>
              <li><Flag size={16} aria-hidden="true" /><div><strong>Cross the line first</strong><p>No one online? Bots fill the lanes in seconds.</p></div></li>
            </ol>
          </>
        )}

        <p className="rl-rewards">
          <span>1st place <b>+15 XP</b></span>
          <span>2nd place <b>+5 XP</b></span>
          <Link to="/league" className="lobby-record-link">Race XP counts in your league <ArrowRight size={14} /></Link>
        </p>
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

  return (
    <div className={`game-zone race-view rx ${hasFinished ? 'rx-done' : ''} ${isCrowded ? 'rx-many' : ''}`}>
      <div className="rx-bar">
        <button className="race-back" onClick={leaveRace}><ArrowLeft size={15} /> {isWaiting ? 'Cancel search' : room ? 'Back to the room' : 'Leave race'}</button>
        {!isWaiting && <span className="rx-clock"><Clock3 size={14} /> {formatRaceTime(elapsedSeconds)}</span>}
      </div>

      {isWaiting ? (
        <section className="rx-wait">
          <header>
            <div>
              <h1>Lining up your race</h1>
              <p aria-live="polite">Looking for other typists. Bots take any lane that stays empty.</p>
            </div>
            <p className="rx-wait-left">
              {waited < BOTS_JOIN_AFTER
                ? <><strong>{BOTS_JOIN_AFTER - waited}</strong> {BOTS_JOIN_AFTER - waited === 1 ? 'second' : 'seconds'} left</>
                : 'Filling the last lanes…'}
            </p>
          </header>
          <div className="rx-start">
            <span className="rx-start-time" aria-hidden="true"><i style={{ animationDuration: `${BOTS_JOIN_AFTER}s` }} /></span>
            <ol>
              {[0, 1, 2, 3].map((slot) => {
                const racer = lanes[slot];
                return (
                  <li className={racer ? 'rx-start-in' : ''} key={racer?.id ?? slot}>
                    <strong>{racer?.name ?? `Lane ${slot + 1}`}</strong>
                    <span className="rx-start-car">{racer && <RaceCar color={colorOf(racer.id, slot)} />}</span>
                    <small>{!racer ? 'Searching…' : racer.id === playerId ? 'You’re ready' : 'Ready'}</small>
                  </li>
                );
              })}
            </ol>
            <span className="rl-finish" aria-hidden="true" />
          </div>
          <p className="rx-tip"><Zap size={14} aria-hidden="true" /> Accuracy wins races. A wrong letter doesn’t move your car.</p>
          {error && <p className="arena-error" role="alert">{error}</p>}
        </section>
      ) : (
        <>
          {error && <p className="arena-error" role="alert">{error}</p>}
          {hasFinished ? (
            <RaceFinish
              standings={standings}
              playerId={playerId}
              length={race.sentence.length}
              colorOf={(racerId) => colorOf(racerId, lanes.findIndex((racer) => racer.id === racerId))}
              accuracy={metrics.accuracy}
              signedIn={Boolean(token)}
              xp={raceXp}
              timeNote={timeNote}
              goalReached={goalReached}
              note={raceXp !== null ? '' : saveNotice || (!token ? 'Sign in to save results and earn XP.' : 'Saving your result…')}
            >
              {room ? <button className="primary-button" onClick={leaveRace}>Back to the room <kbd>Enter</kbd></button>
                : <button className="primary-button" onClick={findRace}><RotateCcw size={16} /> Race again <kbd>Enter</kbd></button>}
              {rival && <button className="secondary-button rf-rematch" disabled={asking?.userId === rival.id} onClick={() => ask({ id: rival.id, name: rival.name, raceId: race.id })}><Repeat size={15} /> {asking?.userId === rival.id ? <span>Asked <em>{rival.name}</em></span> : <span>Rematch with <em>{rival.name}</em></span>}</button>}
              <button className="secondary-button" onClick={() => setSharing(true)}><Swords size={15} /> Challenge a friend</button>
              {token && !rival && !room && <Link to="/stats?tab=races" className="secondary-button">My matches <ArrowRight size={15} /></Link>}
            </RaceFinish>
          ) : (
            <>
            <section className={`rx-track ${isCountdown ? 'rx-track-lineup' : ''}`} aria-label="Race track">
              {lanes.map((racer, index) => {
                const isYou = racer.id === playerId;
                const progress = Math.min(1, racer.progress / race.sentence.length);
                return (
                  <div className={`rx-lane ${isYou ? 'rx-lane-you' : ''}`} key={racer.id}>
                    <strong className="rx-name">{racer.name}</strong>
                    <div className="rx-road">
                      {/* cars wait short of the line until they have really finished, then cross it */}
                      <span className={`rx-car ${isRunning && !racer.finishedAt && racer.progress > 0 ? 'rx-driving' : ''}`} style={{ '--at': racer.finishedAt ? 1 : 0, '--done': progress } as CSSProperties}><RaceCar color={colorOf(racer.id, index)} /></span>
                    </div>
                    <span className="rx-score">
                      {racer.finishedAt && <b className={isYou ? 'rx-place rx-place-you' : 'rx-place'}>{ordinal(placeOf(racer.id))}</b>}
                      <strong>{racer.wpm}</strong> <small>wpm</small>
                    </span>
                  </div>
                );
              })}
              <span className="rx-finish" aria-hidden="true" />
              {isCountdown && <strong className="rx-countdown" role="timer" aria-live="assertive" key={race.countdownSeconds}>{race.countdownSeconds}</strong>}
            </section>
              <section className="rx-type" aria-label="Race text">
                <div className="rx-type-head">
                  {isRunning ? (
                    <p className="rx-live">
                      <span className="rx-live-place"><strong>{ordinal(placeOf(playerId))}</strong> of {race.racers.length}</span>
                      <span><strong>{ownRacer?.wpm ?? 0}</strong> wpm</span>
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
                    : isFinished ? room ? 'Press Enter to go back to the room.' : 'Press Enter for a new race.'
                      : !inputFocused ? 'Paused. Click the text to keep typing.'
                        : `Racing ${rivalsText}. Mistakes turn red; backspace to fix them. Esc pauses.`}
                </p>
              </section>
            </>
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