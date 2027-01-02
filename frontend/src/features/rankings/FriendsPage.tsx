import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { addFriend, answerFriend, getFriends, knownFriends, removeFriend, type Account } from '../../api';
import ErrorState from '../../components/ErrorState';
import { PageSkeleton } from '../../components/Loading';
import { useBusyNow } from '../../lib/busy';
import { countryFlag, countryName } from '../../lib/countries';
import { initial } from '../../lib/format';
import { useInvites } from '../race/RaceInvites';
import { t, tx } from '../../lib/i18n';

const TESTS = [15, 30, 60] as const;
const REFRESH_MS = 15_000;

/** The people you know: who is here, and who is fastest. */
export default function FriendsPage({ user, token, onChange }: { user: Account | null; token: string; onChange: (waiting: number) => void }) {
  const [data, setData] = useState(() => (token ? knownFriends(token) : null));
  const [failed, setFailed] = useState('');
  const [seconds, setSeconds] = useState<(typeof TESTS)[number]>(30);
  const [username, setUsername] = useState('');
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [sending, setSending] = useState(false);
  const [leaving, setLeaving] = useState('');
  const [copied, setCopied] = useState(false);
  const { asking, ask } = useInvites();
  const busy = useBusyNow();

  const load = useCallback((signal?: AbortSignal) => getFriends(token, signal).then((next) => { if (signal?.aborted) return; setData(next); setFailed(''); onChange(next.incoming.length); })
    .catch((reason) => { if (!signal?.aborted) setFailed(reason instanceof Error ? reason.message : t('Could not load your friends.')); }), [token, onChange]);
  useEffect(() => {
    if (!token) return;
    const stop = new AbortController();
    void load(stop.signal);
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(stop.signal); }, REFRESH_MS);
    return () => { stop.abort(); window.clearInterval(timer); };
  }, [token, load]);

  if (!user) return (
    <div className="game-zone fr">
      <header className="ex-head"><div><h1>{t('Friends')}</h1><p>{t('Add people you know, see when they are online and race them. Your own small leaderboard, without strangers.')}</p></div>
        <Link to="/signup" state={{ next: '/friends' }} className="primary-button lobby-join">{t('Create free account')}</Link></header>
    </div>
  );

  async function change(job: () => Promise<unknown>, done?: string) {
    try {
      await job();
      if (done) setNote({ text: done });
    } catch (reason) {
      setNote({ text: reason instanceof Error ? reason.message : t('That did not work. Try again.'), bad: true });
    }
    await load();
  }
  async function add(event: FormEvent) {
    event.preventDefault();
    if (!username.trim()) return;
    setSending(true);
    setNote(null);
    try {
      const { status, name } = await addFriend(token, username);
      setNote({ text: status === 'friends' ? t('You and {0} are friends.', name) : t('Asked {0}. They will see it on their Friends page.', name) });
      setUsername('');
      await load();
    } catch (reason) {
      setNote({ text: reason instanceof Error ? reason.message : t('Could not add them. Try again.'), bad: true });
    }
    setSending(false);
  }

  // Fastest first. Whoever has not taken this test comes last, by name.
  const people = [...(data?.people ?? [])].sort((left, right) => (right.best[seconds]?.wpm ?? 0) - (left.best[seconds]?.wpm ?? 0) || left.name.localeCompare(right.name));
  const top = Math.max(1, people[0]?.best[seconds]?.wpm ?? 1);
  const alone = data !== null && data.people.length < 2;
  return (
    <div className="game-zone fr">
      <header className="ex-head">
        <div><h1>{t('Friends')}</h1><p>{alone ? t('Add someone you know by their username, or send them yours.') : t('Your best speeds side by side.')}</p></div>
        <form className="fr-add" onSubmit={add}>
          <input value={username} onChange={(event) => setUsername(event.target.value)} aria-label={t('Friend’s username')} placeholder={t('Friend’s username')} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} maxLength={21} />
          <button type="submit" className="primary-button" disabled={sending || !username.trim()}>{t('Add')}</button>
        </form>
      </header>
      <p className={`fr-note ${note?.bad ? 'fr-bad' : ''}`} role="status">{note?.text}</p>

      {failed && !data && <ErrorState message={failed} onRetry={() => void load()} />}
      {!data && !failed && <PageSkeleton shape="table" label={t('Loading your friends')} />}

      {data && data.incoming.length > 0 && (
        <section className="fr-asks" aria-labelledby="fr-asks">
          <h2 id="fr-asks">{t('Want to be friends')}</h2>
          <ul>{data.incoming.map((person) => (
            <li key={person.id}><span>{person.username ? <Link to={`/u/${person.username}`}>{person.name}</Link> : person.name}{person.username && <small>@{person.username}</small>}</span>
              <button type="button" className="ex-quiet" onClick={() => void change(() => answerFriend(token, person.id, false))}>{t('No thanks')}</button>
              <button type="button" className="primary-button" onClick={() => void change(() => answerFriend(token, person.id, true), t('You and {0} are friends.', person.name))}>{t('Accept')}</button></li>
          ))}</ul>
        </section>
      )}

      {data && !alone && (
        <section aria-label={t('Friends leaderboard')}>
          <div className="lbt-settings"><div role="group" aria-label={t('Test length')} className="lbt-tests">
            {TESTS.map((value) => <button type="button" key={value} data-label={t('{0}s', value)} aria-pressed={seconds === value} aria-label={t('{0} seconds', value)} onClick={() => setSeconds(value)}>{value}s</button>)}
          </div></div>
          <ol className="lbt-rows fr-rows">
            {people.map((person, index) => {
              const best = person.best[seconds];
              const asked = asking?.userId === person.id;
              return (
                <li className={person.isYou ? 'lbt-mine' : ''} style={{ '--share': (best?.wpm ?? 0) / top, '--order': index } as CSSProperties} key={person.id}>
                  <span className="lbt-rank">{best ? index + 1 : '–'}</span>
                  <span className="lbt-who">
                    <span className={`lbt-face ${person.online && !person.isYou ? 'fr-here' : ''}`} aria-hidden="true">{initial(person.name)}</span>
                    <span className="lbt-name">{person.username ? <Link to={`/u/${person.username}`} title={person.name}>{person.name}</Link> : <span className="lbt-text">{person.name}</span>}
                      {person.isYou ? <small>{t('You')}</small> : person.country && <span role="img" aria-label={countryName(person.country)}>{countryFlag(person.country)}</span>}</span>
                  </span>
                  <span className="lbt-lane">{best ? <><i className="lbt-bar" aria-hidden="true" /><span className="lbt-num">{tx('{0} wpm', <strong>{Math.round(best.wpm)}</strong>)}</span></> : <span className="lbt-num">{t('No {0}s test yet', seconds)}</span>}</span>
                  {person.isYou ? <span className="fr-acts" /> : leaving === person.id ? (
                    <span className="fr-acts"><button type="button" className="ex-quiet fr-bad" onClick={() => { setLeaving(''); void change(() => removeFriend(token, person.id)); }}>{t('Remove')}</button><button type="button" className="ex-quiet" onClick={() => setLeaving('')}>{t('Keep')}</button></span>
                  ) : (
                    <span className="fr-acts">
                      {person.online ? <button type="button" className="on-race" disabled={asked || Boolean(busy)} title={person.away ? t('They will see your invite if they come back in the next few minutes') : person.busy ? t('They will see your invite when they finish') : undefined} onClick={() => ask(person)}>{asked ? t('Asked') : t('Race')}</button> : <small>{t('Offline')}</small>}
                      <button type="button" className="fr-x" aria-label={t('Remove {0}', person.name)} title={t('Remove friend')} onClick={() => setLeaving(person.id)}><X size={16} /></button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {data && data.outgoing.length > 0 && (
        <section className="fr-asks" aria-labelledby="fr-out">
          <h2 id="fr-out">{t('Waiting for an answer')}</h2>
          <ul>{data.outgoing.map((person) => <li key={person.id}><span>{person.name}{person.username && <small>@{person.username}</small>}</span><button type="button" className="ex-quiet" onClick={() => void change(() => removeFriend(token, person.id))}>{t('Take back')}</button></li>)}</ul>
        </section>
      )}

      {data && user.username && (
        <section className="lbt-invite fr-you"><p>{tx('Your username is {0}', <b>{user.username}</b>)}</p>
          <button type="button" onClick={() => { navigator.clipboard?.writeText(t('Race me on KeyRush. My username is {0}: {1}/u/{2}', user.username, window.location.origin, user.username)).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }).catch(() => undefined); }}>{copied ? <><Check size={15} /> {t('Copied')}</> : <><Copy size={15} /> {t('Copy an invite')}</>}</button></section>
      )}
    </div>
  );
}
