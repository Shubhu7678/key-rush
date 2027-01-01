import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getOnlinePeople, type OnlinePeople, type OnlinePerson } from './api';
import { ChevronDown } from 'lucide-react';
import { useBusyNow } from './busy';
import { countryFlag, countryName } from './countries';
import { useInvites } from './RaceInvites';
import { shortTime } from './typingTime';

/** Names shown before "Show all". */
const FIRST = 3;
const REFRESH_MS = 5_000;
const doing = { race: 'In a race', test: 'In a test' };

const initial = (person: OnlinePerson) => person.name.trim().charAt(0).toUpperCase();

/** Free people first when the list opens. After that everyone keeps their place, so a row never moves under the pointer. */
function arrange(people: OnlinePerson[], shown: OnlinePerson[] = []) {
  const place = new Map(shown.map((person, index) => [person.id, index]));
  const rank = (person: OnlinePerson) => (person.isYou ? 2e6 : place.get(person.id) ?? 1e6 + Number(Boolean(person.busy)) + 2 * Number(Boolean(person.away)));
  return [...people].sort((left, right) => rank(left) - rank(right));
}

/** Who is online: three names first, everyone on request. Mounted only while it is on screen. */
function OnlineList({ online, token, first = null, onPick }: { online: number; token: string; first?: OnlinePeople | null; onPick?: () => void }) {
  const [all, setAll] = useState(false);
  const [data, setData] = useState<OnlinePeople | null>(first && { ...first, people: arrange(first.people) });
  const [failed, setFailed] = useState(false);
  const { asking, ask } = useInvites();
  const busy = useBusyNow();

  // Asked for only while the list is open, and kept fresh so nobody looks free when they are not.
  useEffect(() => {
    let cancelled = false;
    const stop = new AbortController();
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      getOnlinePeople(token, stop.signal)
        .then((next) => { if (!cancelled) { setData((shown) => ({ ...next, people: arrange(next.people, shown?.people) })); setFailed(false); } })
        .catch(() => { if (!cancelled) setFailed(true); });
    };
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => { cancelled = true; stop.abort(); window.clearInterval(timer); };
  }, [online, token]);

  const people = data?.people ?? [];
  const shown = all ? people : people.slice(0, FIRST);
  const unlisted = data ? data.signedIn - people.length : 0;
  return (
    <>
        {!data ? (
          failed ? <p className="on-note">Couldn’t load the list. Trying again…</p>
            : <ul aria-label="Loading">{Array.from({ length: Math.min(online, FIRST) }, (_, index) => <li className="on-wait" key={index}><i /><span /></li>)}</ul>
        ) : (
          <>
            {shown.length > 0 && (
              <ul className={all ? 'on-all' : ''} tabIndex={all ? 0 : undefined} aria-label="People online">
                {shown.map((person, index) => {
                  const about = [person.bestWpm ? `${person.bestWpm} wpm` : '', person.isYou ? '' : person.away ? 'Away' : person.busy ? doing[person.busy] : ''].filter(Boolean).join(' · ');
                  const row = <>
                    <i className={person.away && !person.isYou ? 'on-away' : person.busy && !person.isYou ? 'on-busy' : 'on-free'} aria-hidden="true">{initial(person)}</i>
                    <span><b title={person.name}><em>{person.name}</em>{person.country && <small role="img" aria-label={countryName(person.country)} title={countryName(person.country)}>{countryFlag(person.country)}</small>}</b>{about && <small>{about}</small>}</span>
                  </>;
                  const asked = asking?.userId === person.id;
                  return (
                    <li key={person.id ?? `${index}-${person.name}`}>
                      {person.username ? <Link className="on-who" to={`/u/${person.username}`} onClick={onPick}>{row}</Link> : <span className="on-who">{row}</span>}
                      {person.todaySeconds != null && <span className="on-today"><b className={person.todaySeconds ? '' : 'on-none'}>{person.todaySeconds ? shortTime(person.todaySeconds) : 'Not yet'}</b><small>today</small></span>}
                      {person.isYou ? <small className="on-you">You</small> : token && person.id && (
                        <button type="button" className="on-race" disabled={asked || Boolean(busy)} aria-label={asked ? `${person.name} asked` : `Race ${person.name}`} title={busy ? 'Finish what you are typing first' : person.away ? 'They will see your invite if they come back in the next few minutes' : person.busy ? 'They will see your invite when they finish' : undefined} onClick={() => { ask(person); onPick?.(); }}>{asked ? 'Asked' : 'Race'}</button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {!all && people.length > FIRST && <button type="button" className="on-more" onClick={() => setAll(true)}>Show all {data.signedIn.toLocaleString()}</button>}
            {all && unlisted > 0 && <p className="on-note">and {unlisted.toLocaleString()} more</p>}
            {Boolean(data.hidden) && <p className="on-note">{shown.length > 0 && '+ '}{data.hidden!.toLocaleString()} not listed</p>}
            {data.guests > 0 && <p className="on-note on-guests">{shown.length > 0 && '+ '}{data.guests.toLocaleString()} {data.guests === 1 ? 'guest' : 'guests'}{!token && (data.guests === 1 ? ' (you)' : ', including you')}</p>}
            {!token && shown.length > 0 && <Link className="on-more" to="/login">Sign in to race them</Link>}
          </>
        )}
    </>
  );
}

/** The "2 online" count in the top bar. A click lists who they are. */
export default function OnlineMenu({ online, token }: { online: number; token: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<OnlinePeople | null>(null);
  const [asked, setAsked] = useState(false);
  // The letters on the button. The list then opens with these names already in it.
  useEffect(() => {
    let cancelled = false;
    getOnlinePeople(token).then((next) => { if (!cancelled) setSeen(next); }).catch(() => undefined).finally(() => { if (!cancelled) setAsked(true); });
    return () => { cancelled = true; };
  }, [online, token]);
  const close = () => { if (menu.current) menu.current.open = false; };

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOutside);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeOutside); };
  }, [open]);

  // Shown once the letters are known, so the button does not grow in front of the player.
  if (!asked) return null;
  const faces = arrange(seen?.people ?? []).slice(0, 3);
  return (
    <details className="on-menu" ref={menu} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="online-count" title="See who is online">
        {faces.length > 0 ? <span className="on-faces" aria-hidden="true">{faces.map((person) => <i key={person.id}>{initial(person)}</i>)}</span> : <span className="on-dot" aria-hidden="true" />}
        {online.toLocaleString()} online <ChevronDown size={15} aria-hidden="true" />
      </summary>
      <div className="on-pop">
        <h2>Online now</h2>
        {open && <OnlineList online={online} token={token} first={seen} onPick={close} />}
      </div>
    </details>
  );
}

const PHONE = '(max-width: 780px)';

/** The same list on the race page, for phones, where the top bar has no room for the count. */
export function OnlineHere({ online, token }: { online: number | null; token: string }) {
  const [phone, setPhone] = useState(() => window.matchMedia?.(PHONE).matches ?? false);
  const section = useRef<HTMLElement>(null);
  const { hash, key } = useLocation();
  useEffect(() => {
    const query = window.matchMedia?.(PHONE);
    const update = () => setPhone(query.matches);
    query?.addEventListener('change', update);
    return () => query?.removeEventListener('change', update);
  }, []);
  // A lone "1 online" is only the player themselves.
  const shown = phone && online !== null && online > 1;
  useEffect(() => {
    if (shown && hash === '#online') section.current?.scrollIntoView({ block: 'start' });
  }, [shown, hash, key]);
  if (!shown) return null;
  return (
    <section className="on-pop on-here" ref={section} aria-labelledby="on-here-title">
      <h2 id="on-here-title"><i aria-hidden="true" />{online.toLocaleString()} online now</h2>
      <OnlineList online={online} token={token} />
    </section>
  );
}
