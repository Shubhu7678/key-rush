import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, Clock3, Repeat, RotateCcw, Swords } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getRace, joinRace, lookAtRoom, updateRaceProgress, type JoinedRace, type RaceState, type RaceStats } from '../../api';
import { ShareDialog } from '../../app/pages';
import PassageText from '../../components/PassageText';
import TypingInput from '../../components/TypingInput';
import { useBusy } from '../../lib/busy';
import { ordinal, plural, raceClock } from '../../lib/format';
import { addGuestRun, guestPace } from '../../lib/guestRuns';
import { calculateKeyStats } from '../../lib/keyStats';
import { calculateMetrics } from '../../lib/metrics';
import { keySound } from '../../lib/sound';
import { notSavedNote, saveRun } from '../../lib/unsavedRuns';
import { addSample, buildChallengeRun, type Sample } from '../practice/recording';
import RaceFinish from './RaceFinish';
import { useInvites } from './RaceInvites';
import RaceLobby from './RaceLobby';
import RaceTrack from './RaceTrack';
import RaceWaiting from './RaceWaiting';
import { createChallengeLink } from './challengeLink';
import { FEW_LANES, RIVAL_COLORS } from './rivals';
import { keepSeat, readSeat } from './roomSeat';
import { t, tx } from '../../lib/i18n';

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

  const ownPlace = hasFinished ? placeOf(playerId) : 0;
  const canStartWithEnter = (!race && lobbyState !== 'searching') || hasFinished || isFinished;
  const isCrowded = (race?.racers.length ?? 0) > FEW_LANES;

  const isWaiting = race?.status === 'waiting';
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
        if (!cancelled) setError(reason instanceof Error ? reason.message : t('Race connection lost.'));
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
      setSaveNotice(t('Saved on this device. Sign up to keep it.'));
      return;
    }
    saveRun(token, record).then(({ session }) => {
      setRaceXp(session.xpEarned ?? 0);
      setSaveNotice(t('Race saved to your stats.'));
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
      const result = await joinRace(playerName || t('Guest'), token
        ? { wpm: Math.round(raceStats?.averageWpm || averageWpm), races: raceStats?.races ?? 0 }
        : guestPace(), token);
      setPlayerId(result.playerId);
      setRace(result.race);
      setLobbyState('idle');
    } catch (reason) {
      setLobbyState('error');
      setError(reason instanceof Error ? reason.message : t('Could not find a race.'));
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
    return <RaceLobby token={token} online={online} raceStats={raceStats} searching={lobbyState === 'searching'} error={lobbyState === 'error' ? error : ''} onFind={findRace} />;
  }

  const humans = race.racers.filter((racer) => !racer.isBot).length;
  const otherPeople = humans - 1;
  const bots = race.racers.length - humans;
  const rivalsText = [
    otherPeople ? `${plural(otherPeople, 'person', 'people')}` : '',
    bots ? `${plural(bots, 'bot')}` : '',
  ].filter(Boolean).join(` ${t('and')} `) || t('the clock');
  const colorOf = (racerId: string, index: number) => (racerId === playerId ? 'var(--fill)' : RIVAL_COLORS[(index - 1) % RIVAL_COLORS.length]);

  return (
    <div className={`game-zone race-view rx ${hasFinished ? 'rx-done' : ''} ${isCrowded ? 'rx-many' : ''}`}>
      <div className="rx-bar">
        <button className="race-back" onClick={leaveRace}><ArrowLeft size={15} /> {isWaiting ? t('Cancel search') : room ? t('Back to the room') : t('Leave race')}</button>
        {!isWaiting && <span className="rx-clock"><Clock3 size={14} /> {raceClock(elapsedSeconds)}</span>}
      </div>

      {isWaiting ? (
        <RaceWaiting lanes={lanes} playerId={playerId} colorOf={colorOf} error={error} />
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
              note={raceXp !== null ? '' : saveNotice || (!token ? t('Sign in to save results and earn XP.') : t('Saving your result…'))}
            >
              {room ? <button className="primary-button" onClick={leaveRace}>{tx('Back to the room {0}', <kbd>{t('Enter')}</kbd>)}</button>
                : <button className="primary-button" onClick={findRace}><RotateCcw size={16} /> {tx('Race again {0}', <kbd>{t('Enter')}</kbd>)}</button>}
              {rival && <button className="secondary-button rf-rematch" disabled={asking?.userId === rival.id} onClick={() => ask({ id: rival.id, name: rival.name, raceId: race.id })}><Repeat size={15} /> {asking?.userId === rival.id ? <span>{tx('Asked {0}', <em>{rival.name}</em>)}</span> : <span>{tx('Rematch with {0}', <em>{rival.name}</em>)}</span>}</button>}
              <button className="secondary-button" onClick={() => setSharing(true)}><Swords size={15} /> {t('Challenge a friend')}</button>
              {token && !rival && !room && <Link to="/stats?tab=races" className="secondary-button">{t('My matches')} <ArrowRight size={15} /></Link>}
            </RaceFinish>
          ) : (
            <>
              <RaceTrack race={race} lanes={lanes} playerId={playerId} placeOf={placeOf} colorOf={colorOf} />
              <section className="rx-type" aria-label={t('Race text')}>
                <div className="rx-type-head">
                  {isRunning ? (
                    <p className="rx-live">
                      <span className="rx-live-place">{tx('{0} of {1}', <strong>{ordinal(placeOf(playerId))}</strong>, race.racers.length)}</span>
                      <span>{tx('{0} wpm', <strong>{ownRacer?.wpm ?? 0}</strong>)}</span>
                      <span>{tx('{0} accuracy', <strong>{metrics.accuracy}%</strong>)}</span>
                    </p>
                  ) : <h2>{isFinished ? t('Time’s up. This race is over.') : t('Read ahead. Typing opens in {0}s.', race.countdownSeconds)}</h2>}
                </div>
                <div ref={promptRef} className={`race-prompt ${isFinished ? 'race-prompt-finished' : ''} ${isRunning && !inputFocused ? 'race-prompt-paused' : ''}`} onClick={() => inputRef.current?.focus()}>
                  {!isFinished && <span ref={caretRef} className="rx-caret" aria-hidden="true" />}
                  <PassageText passage={race.sentence} typed={typedText} showNext={!isFinished} showWord={!isFinished} />
                  <TypingInput ref={inputRef} value={typedText} onChange={handleTyping} onKeyDown={handleKeyDown} onFocus={() => setInputFocused(true)} onBlur={() => setInputFocused(false)} aria-label={t('Type to race')} disabled={!isRunning} />
                </div>
                <p className="rx-hint" aria-live="polite">
                  {isCountdown ? t('Rest your fingers on the home row: A S D F and J K L ;')
                    : isFinished ? room ? t('Press Enter to go back to the room.') : t('Press Enter for a new race.')
                      : !inputFocused ? t('Paused. Click the text to keep typing.')
                        : t('Racing {0}. Mistakes turn red; backspace to fix them. Esc pauses.', rivalsText)}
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
          label={t('Online race · {0} of {1}', ordinal(ownPlace), race.racers.length)}
          token={token}
          createLink={async () => {
            const run = buildChallengeRun(race.sentence, typedText.length, raceSamples.current);
            if (!run) throw new Error('Race too short');
            return createChallengeLink(token, { name: playerName, source: 'race', passage: run.passage, wpm: ownRacer.wpm, accuracy: metrics.accuracy, timeline: run.timeline });
          }}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}
