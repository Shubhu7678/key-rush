import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, Share2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { createRoom, joinRoom, leaveRoom, lookAtRoom, RequestError, startRoom, type RoomSeat, type RoomState } from '../../api';
import { initial } from '../../lib/format';
import { keepSeat, readSeat, type Seat } from './roomSeat';

const LOOK_MS = 2_000;
const NAME_KEY = 'keyrush-room-name';

const messageOf = (reason: unknown) => (reason instanceof RequestError ? reason.message : 'No connection to the room. Trying again…');

/** A race for the people who have the link. */
export default function RoomPage({ code, playerName, token }: { code: string; playerName: string; token: string }) {
  const navigate = useNavigate();
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [entry, setEntry] = useState('');
  const [room, setRoom] = useState<RoomState | null>(null);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState(false);
  const [working, setWorking] = useState(false);
  const [copied, setCopied] = useState(false);
  const seat = useRef<Seat | null>(null);
  const [seated, setSeated] = useState(false);
  const callMe = token ? playerName : name.trim();

  const show = useCallback((next: RoomState) => {
    setError('');
    setRoom(next);
    const mine = seat.current;
    if (!next.race || !mine || mine.raced === next.race.id) return;
    // Remembered, so leaving the race early does not send this player straight back into it.
    keepSeat(next.code, seat.current = { ...mine, raced: next.race.id });
    navigate('/game-zone', { state: { invited: { race: next.race, playerId: mine.id }, room: next.code } });
  }, [navigate]);

  const sit = useCallback(async (job: () => Promise<{ seat: RoomSeat; room: RoomState }>) => {
    setWorking(true);
    setError('');
    try {
      const answer = await job();
      seat.current = answer.seat;
      keepSeat(answer.room.code, answer.seat);
      setClosed(false);
      setSeated(true);
      show(answer.room);
      return answer.room.code;
    } catch (reason) {
      setError(reason instanceof RequestError ? reason.message : 'Could not reach the room. Check your connection and try again.');
      if (reason instanceof RequestError && reason.status === 404) setClosed(true);
      return null;
    } finally {
      setWorking(false);
    }
  }, [show]);

  // Whoever signed in has a name already. A guest is asked for one first.
  const tried = useRef('');
  useEffect(() => {
    setRoom((current) => (current?.code === code ? current : null));
    setClosed(false);
    seat.current = code ? readSeat(code) : null;
    setSeated(Boolean(seat.current));
    if (!code || seat.current || !token || tried.current === code) return;
    tried.current = code;
    void sit(() => joinRoom(token, code, playerName));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, token]);

  useEffect(() => {
    if (!code || !seated) return;
    let stopped = false;
    let asking = false;
    const look = async () => {
      if (asking || !seat.current) return;
      asking = true;
      try {
        const next = await lookAtRoom(code, seat.current.key);
        if (!stopped) show(next.room);
      } catch (reason) {
        if (!stopped) {
          setError(messageOf(reason));
          if (reason instanceof RequestError && (reason.status === 404 || reason.status === 410)) {
            keepSeat(code, seat.current = null);
            setSeated(false);
            setRoom(null);
            setClosed(reason.status === 404);
          }
        }
      }
      asking = false;
    };
    void look();
    const timer = window.setInterval(look, LOOK_MS);
    document.addEventListener('visibilitychange', look);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, [code, seated, show]);

  const isHost = Boolean(room && room.host === room.you);
  const ready = Boolean(room && room.players.filter((player) => !player.racing).length > 1 && !room.underWay);
  const start = useCallback(async () => {
    if (!seat.current || working) return;
    setWorking(true);
    try { show((await startRoom(code, seat.current.key)).room); } catch (reason) { setError(messageOf(reason)); }
    setWorking(false);
  }, [code, show, working]);
  useEffect(() => {
    if (!isHost || !ready) return;
    const onEnter = (event: KeyboardEvent) => { if (event.key === 'Enter' && event.target === document.body) void start(); };
    window.addEventListener('keydown', onEnter);
    return () => window.removeEventListener('keydown', onEnter);
  }, [isHost, ready, start]);

  function rememberName() { if (!token) localStorage.setItem(NAME_KEY, callMe); }
  async function make(event: FormEvent) {
    event.preventDefault();
    rememberName();
    const made = await sit(() => createRoom(token, callMe));
    if (made) navigate(`/room/${made}`);
  }
  function enter(event: FormEvent) {
    event.preventDefault();
    // The whole link works as well as the code at its end.
    const typed = entry.trim().toLowerCase().split('/').filter(Boolean).pop() ?? '';
    if (typed) navigate(`/room/${encodeURIComponent(typed)}`);
  }
  const nameField = !token && (
    <input className="rm-input" value={name} onChange={(event) => setName(event.target.value)} aria-label="Your name" placeholder="Your name" maxLength={24} autoComplete="nickname" required />
  );

  if (!code || closed) return (
    <div className="game-zone rm">
      <Link to="/game-zone" className="race-back"><ArrowLeft size={15} /> Race online</Link>
      <header className="ex-head"><div><h1>{closed ? 'This room is closed' : 'Race with friends'}</h1><p>{closed ? 'Rooms close a few hours after the last race. Start a new one and send that link.' : 'Make a room, send the link, and up to 20 people race the same text. Nobody needs an account.'}</p></div></header>
      <form className="rm-form" onSubmit={make}>{nameField}<button type="submit" className="primary-button lobby-join" disabled={working}>Make a room <ArrowRight size={18} /></button></form>
      <form className="rm-form rm-code" onSubmit={enter}><label htmlFor="rm-code">Have a code?</label><input id="rm-code" className="rm-input" value={entry} onChange={(event) => setEntry(event.target.value)} placeholder="Code or link" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} /><button type="submit" className="secondary-button" disabled={!entry.trim()}>Join</button></form>
      {error && !closed && <p className="arena-error" role="alert">{error}</p>}
    </div>
  );

  if (!seated || !room) return (
    <div className="game-zone rm">
      <header className="ex-head"><div><h1>Join the race</h1><p>{error || (token || seated ? 'Taking you in…' : 'Friends are waiting in this room. Which name should they see?')}</p></div></header>
      {!seated && (!token || error) && <form className="rm-form" onSubmit={(event) => { event.preventDefault(); rememberName(); void sit(() => joinRoom(token, code, callMe)); }}>{nameField}<button type="submit" className="primary-button lobby-join" disabled={working}>Join <ArrowRight size={18} /></button></form>}
    </div>
  );

  const link = `${window.location.origin}/room/${room.code}`;
  const hostName = room.players.find((player) => player.id === room.host)?.name;
  return (
    <div className="game-zone rm">
      <header className="ex-head">
        <div><h1>Your race room</h1><p>Everyone with this link can join.</p></div>
        <button type="button" className="ex-quiet" onClick={() => { if (seat.current) void leaveRoom(room.code, seat.current.key).catch(() => undefined); keepSeat(room.code, null); navigate('/game-zone'); }}>Leave room</button>
      </header>
      <div className="rm-link">
        <input readOnly value={link} aria-label="Link to this room" onFocus={(event) => event.currentTarget.select()} />
        <button type="button" className="secondary-button" onClick={() => { navigator.clipboard?.writeText(link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }).catch(() => undefined); }}>{copied ? <><Check size={16} /> Copied</> : <><Copy size={16} /> Copy link</>}</button>
        {'share' in navigator && <button type="button" className="secondary-button rm-share" onClick={() => { navigator.share({ title: 'Race me on KeyRush', url: link }).catch(() => undefined); }}><Share2 size={16} /> Share</button>}
      </div>
      <div className="rm-go" role="status">
        {isHost ? <button type="button" className="primary-button lobby-join" disabled={!ready || working} onClick={() => void start()}>Start the race {ready && <kbd>Enter</kbd>}</button> : null}
        <p>{error || (room.underWay ? 'A race is going on. The next one can start when it ends.' : !ready ? 'Waiting for one more person to join.' : isHost ? `${room.players.length} people are ready.` : `Waiting for ${hostName ?? 'someone'} to start the race.`)}</p>
      </div>
      <section aria-labelledby="rm-who">
        <h2 id="rm-who">In the room <span>{room.players.length} of {room.most}</span></h2>
        <ul className="rm-players">
          {room.players.map((player) => <li key={player.id}><i className="lbt-face" aria-hidden="true">{initial(player.name)}</i><b title={player.name}>{player.name}</b><span>{[player.id === room.you && 'You', player.id === room.host && 'Starts the race', player.racing && 'Racing'].filter(Boolean).join(' · ')}</span></li>)}
        </ul>
      </section>
    </div>
  );
}
