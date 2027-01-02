import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { acceptInvite, cancelInvite, declineInvite, getIncomingInvite, getSentInvite, sendInvite, type IncomingInvite, type JoinedRace, type SentInvite } from '../../api';
import { useBusyNow } from '../../lib/busy';
import { initial } from '../../lib/format';
import { t, tx } from '../../lib/i18n';

const LOOK_MS = 5_000;
const ANSWER_MS = 2_000;
/** After a failed request, so a server that is down or older than this feature is not asked again and again. */
const RETRY_MS = 30_000;
const NOTICE_MS = 5_000;

interface Invites {
  /** The person being asked right now. */
  asking: { userId: string; name: string } | null;
  /** `raceId` when it is a rival from that race; `id` is then their place in it, not their account. */
  ask: (person: { id: string; name: string; raceId?: string }) => void;
}
const Context = createContext<Invites>({ asking: null, ask: () => undefined });
export const useInvites = () => useContext(Context);

/** Runs `job` now and again after each answer, `ms` apart, while the tab is on screen. */
function useAsk(on: boolean, ms: number, job: (signal: AbortSignal) => Promise<unknown>) {
  const latest = useRef(job);
  latest.current = job;
  useEffect(() => {
    if (!on) return;
    let timer = 0;
    let stopped = false;
    let asking = false;
    const stop = new AbortController();
    const run = async () => {
      window.clearTimeout(timer);
      if (stopped || asking || document.visibilityState !== 'visible') return;
      asking = true;
      const wait = await latest.current(stop.signal).then(() => ms, () => RETRY_MS);
      asking = false;
      if (!stopped) timer = window.setTimeout(run, wait);
    };
    void run();
    document.addEventListener('visibilitychange', run);
    return () => { stopped = true; stop.abort(); window.clearTimeout(timer); document.removeEventListener('visibilitychange', run); };
  }, [on, ms]);
}

/** An invite is open for this long. The server says how much of it is left. */
const OPEN_MS = 3 * 60_000;

/** Their first letter in a ring that runs out with the invite, and the time left as numbers for whoever is waiting. */
function Waiting({ name, leftMs, clock }: { name: string; leftMs?: number; clock?: boolean }) {
  // Fixed when the card appears, so a slow answer from the server cannot make the time jump.
  const [endsAt] = useState(() => (leftMs === undefined ? null : Date.now() + leftMs));
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (endsAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [endsAt]);
  const left = endsAt === null ? OPEN_MS : Math.min(OPEN_MS, Math.max(0, endsAt - now));
  const seconds = Math.ceil(left / 1000);
  // Hidden from screen readers, which would otherwise read the card out again every second.
  return (
    <>
      <i className="iv-ring" aria-hidden="true">
        <svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="20.5" /><circle cx="22" cy="22" r="20.5" pathLength="1" style={{ strokeDashoffset: 1 - left / OPEN_MS }} /></svg>
        <b>{initial(name)}</b>
      </i>
      {clock && endsAt !== null && <time aria-hidden="true">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</time>}
    </>
  );
}

/** Race invites, on every page: the card asking you to race, and the one waiting for somebody's answer. */
export default function RaceInvites({ token, online, children }: { token: string; online: number | null; children: ReactNode }) {
  const navigate = useNavigate();
  const busy = useBusyNow();
  const [incoming, setIncoming] = useState<IncomingInvite | null>(null);
  const [sent, setSent] = useState<(SentInvite & { userId: string }) | null>(null);
  const [asking, setAsking] = useState<Invites['asking']>(null);
  const [notice, setNotice] = useState('');
  const [answering, setAnswering] = useState(false);
  // Answers already given, so a slow look-up cannot bring the card back.
  const answered = useRef(new Set<string>());
  const sentId = useRef('');

  const goRace = useCallback((joined: JoinedRace) => {
    sentId.current = '';
    setSent(null);
    setAsking(null);
    setIncoming(null);
    setNotice('');
    navigate('/game-zone', { state: { invited: joined } });
  }, [navigate]);

  const readAnswer = useCallback((invite: SentInvite, userId: string) => {
    if (sentId.current !== invite.id) return;
    if (invite.status === 'accepted' && invite.race && invite.playerId) return goRace({ race: invite.race, playerId: invite.playerId });
    if (invite.status === 'pending') return setSent({ ...invite, userId });
    sentId.current = '';
    setSent(null);
    setAsking(null);
    if (invite.status === 'declined') setNotice(t('{0} can’t race right now.', invite.name));
    else if (invite.status === 'expired') setNotice(t('No answer from {0}.', invite.name));
  }, [goRace]);

  // Signing out drops everything.
  useEffect(() => () => { sentId.current = ''; setSent(null); setAsking(null); setIncoming(null); setNotice(''); }, [token]);

  // Nobody is asked anything while typing, and with nobody else online there is no one to ask.
  useAsk(Boolean(token) && !busy && (online ?? 0) > 1, LOOK_MS, async (signal) => {
    const { invite } = await getIncomingInvite(token, signal);
    setIncoming(invite && !answered.current.has(invite.id) ? invite : null);
  });
  useAsk(Boolean(token && sent) && !busy, ANSWER_MS, async (signal) => {
    if (sent) readAnswer((await getSentInvite(token, sent.id, signal)).invite, sent.userId);
  });

  const takeBack = useCallback(() => {
    if (!sent) return;
    setSent(null);
    setAsking(null);
    cancelInvite(token, sent.id).then(({ invite }) => {
      // They said yes a moment earlier, so the race is on.
      if (invite.status === 'accepted') readAnswer(invite, sent.userId);
      else if (sentId.current === invite.id) sentId.current = '';
    }).catch(() => undefined);
  }, [sent, token, readAnswer]);

  // Starting something else takes the invite back, or the other person would race alone.
  useEffect(() => {
    if (!busy || !sent) return;
    setNotice(t('Your invite to {0} was taken back because you started typing.', sent.name));
    takeBack();
  }, [busy, sent, takeBack]);

  useEffect(() => {
    if (!notice || busy) return;
    const timer = window.setTimeout(() => setNotice(''), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice, busy]);

  const ask = useCallback((person: { id: string; name: string; raceId?: string }) => {
    setNotice('');
    setSent(null);
    sentId.current = '';
    setAsking({ userId: person.id, name: person.name });
    sendInvite(token, person.raceId ? { raceId: person.raceId, racerId: person.id } : { to: person.id }).then((answer) => {
      if (answer.joined) return goRace(answer.joined);
      if (!answer.invite) return;
      sentId.current = answer.invite.id;
      setSent({ ...answer.invite, userId: person.id });
    }).catch((reason) => {
      setAsking(null);
      setNotice(reason instanceof Error ? reason.message : t('Could not send the invite.'));
    });
  }, [token, goRace]);

  function answer(yes: boolean) {
    if (!incoming || answering) return;
    const { id, name } = incoming;
    if (!yes) {
      answered.current.add(id);
      setIncoming(null);
      declineInvite(token, id).catch(() => undefined);
      return;
    }
    setAnswering(true);
    acceptInvite(token, id)
      .then(({ joined }) => goRace(joined))
      .catch(() => { setIncoming(null); setNotice(t('{0} is no longer waiting.', name)); })
      .finally(() => { answered.current.add(id); setAnswering(false); });
  }

  const value = useMemo(() => ({ asking, ask }), [asking, ask]);
  const doing = !sent ? '' : sent.busy === 'test' ? t('In a test right now') : sent.busy === 'race' ? t('In a race right now') : sent.busy === 'away' ? t('Away right now') : t('They can see your invite');
  return (
    <Context.Provider value={value}>
      {children}
      <div className="iv" role="status">
        {!busy && (incoming ? (
          <section className="iv-card iv-ask" key={incoming.id}>
            <Waiting name={incoming.name} leftMs={incoming.leftMs} />
            <p><strong title={incoming.name}><em>{incoming.name}</em></strong><span>{incoming.rematch ? t('Wants a rematch') : <>{t('Wants to race{0}', incoming.wpm > 0 && ` ${t('· {0} wpm', incoming.wpm)}`)}</>}</span></p>
            <div><button type="button" onClick={() => answer(false)} disabled={answering}>{t('Not now')}</button><button type="button" className="iv-yes" onClick={() => answer(true)} disabled={answering}>{t('Race')}</button></div>
          </section>
        ) : sent ? (
          <section className="iv-card" key={sent.id}>
            <Waiting name={sent.name} leftMs={sent.leftMs} clock />
            <p><strong title={sent.name}>{tx('Waiting for {0}', <em>{sent.name}</em>)}</strong><span>{doing}</span></p>
            <button type="button" className="iv-x" onClick={takeBack} aria-label={t('Cancel your invite to {0}', sent.name)} title={t('Cancel')}><X size={17} aria-hidden="true" /></button>
          </section>
        ) : notice ? <section className="iv-card iv-note"><p><span>{notice}</span></p></section> : null)}
      </div>
    </Context.Provider>
  );
}
