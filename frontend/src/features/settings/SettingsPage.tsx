import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { deleteAccount, getAuthOptions, RequestError, type Account, type ProfileChanges } from '../../api';
import { setTextSize, TEXT_SIZES, textSize } from '../../lib/textSize';

interface SettingsPageProps {
  user: Account | null;
  sound: boolean;
  onSound: (on: boolean) => void;
  examMenu: boolean;
  onExamMenu: (on: boolean) => void;
  /** The menu already has every page, so there is nothing left to switch on. */
  menuGrown: boolean;
  fullMenu: boolean;
  onFullMenu: (on: boolean) => void;
  /** Saves to the account. Returns what went wrong, or null. */
  onChange: (changes: ProfileChanges) => Promise<string | null>;
  token: string;
  onDeleted: () => void;
}

function NameRow({ name, onSave }: { name: string; onSave: (name: string) => Promise<string | null> }) {
  const [draft, setDraft] = useState(name);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const next = draft.trim();
  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    const problem = await onSave(next);
    setSaving(false);
    setNote(problem ?? 'Saved.');
    if (!problem) setDraft(next);
  }
  return (
    <Row id="set-name" title="Name" about={note || 'What others see on leaderboards and in races.'}>
      <form className="set-form" onSubmit={save}>
        <input className="rm-input" value={draft} onChange={(event) => { setDraft(event.target.value); setNote(''); }} aria-labelledby="set-name" aria-describedby="set-name-about" autoComplete="name" minLength={2} maxLength={60} required />
        <button type="submit" className="secondary-button" disabled={saving || next === name || next.length < 2}>Save</button>
      </form>
    </Row>
  );
}

/** Asks for the word first, and for the password when the server says this account has one. */
function DeleteRow({ token, onDeleted }: { token: string; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const [password, setPassword] = useState('');
  const [askPassword, setAskPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function remove(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await deleteAccount(token, password);
      onDeleted();
    } catch (reason) {
      const needsPassword = reason instanceof RequestError && reason.status === 403;
      setError(needsPassword && !askPassword ? '' : reason instanceof RequestError ? reason.message : 'Could not reach KeyRush. Nothing was deleted.');
      if (needsPassword) setAskPassword(true);
      setBusy(false);
    }
  }
  return (
    <>
      <Row id="set-delete" title="Delete account" about="Removes your results, records, friends and certificates for good. Nobody can bring them back.">
        {!open && <button type="button" className="secondary-button" aria-describedby="set-delete-about" onClick={() => setOpen(true)}>Delete account</button>}
      </Row>
      {open && (
        <form className="set-delete" onSubmit={remove}>
          <label htmlFor="set-delete-word">Type DELETE to confirm</label>
          <input id="set-delete-word" className="rm-input" value={word} onChange={(event) => setWord(event.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus />
          {askPassword && <><label htmlFor="set-delete-password">Your password</label><input id="set-delete-password" className="rm-input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" autoFocus /></>}
          <p className="set-error" role="alert">{error}</p>
          <div><button type="submit" className="set-danger" disabled={busy || word.trim().toUpperCase() !== 'DELETE' || (askPassword && !password)}>{busy ? 'Deleting…' : 'Delete for good'}</button>
            <button type="button" className="ex-quiet" onClick={() => { setOpen(false); setWord(''); setPassword(''); setAskPassword(false); setError(''); }}>Keep my account</button></div>
        </form>
      )}
    </>
  );
}

function Row({ id, title, about, children }: { id: string; title: string; about: ReactNode; children: ReactNode }) {
  return (
    <div className="set-row">
      <div><h3 id={id}>{title}</h3><p id={`${id}-about`}>{about}</p></div>
      {children}
    </div>
  );
}

export function Switch({ id, on, busy, onChange }: { id: string; on: boolean; busy?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className="set-switch" role="switch" aria-checked={on} aria-labelledby={id} aria-describedby={`${id}-about`} disabled={busy} onClick={() => onChange(!on)}>
      <i aria-hidden="true" />
    </button>
  );
}

/** The reminder goes out once a day at a fixed moment, so everyone sees what that is on their own clock. */
const localTime = (hourUtc: number) => new Date(new Date().setUTCHours(hourUtc, 0, 0, 0)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export default function SettingsPage({ user, sound, onSound, examMenu, onExamMenu, menuGrown, fullMenu, onFullMenu, onChange, token, onDeleted }: SettingsPageProps) {
  const [size, setSize] = useState(textSize);
  const [saving, setSaving] = useState<ProfileChanges | null>(null);
  const [error, setError] = useState('');
  // Null until known, and on a server that sends no reminders.
  const [reminderHour, setReminderHour] = useState<number | null>(null);
  const signedIn = Boolean(user);
  useEffect(() => {
    if (!signedIn) return;
    let stopped = false;
    getAuthOptions().then(({ reminderHourUtc }) => { if (!stopped) setReminderHour(reminderHourUtc ?? null); }).catch(() => undefined);
    return () => { stopped = true; };
  }, [signedIn]);

  async function save(changes: ProfileChanges) {
    setSaving(changes);
    setError('');
    setError(await onChange(changes) ?? '');
    setSaving(null);
  }

  // The switch moves at once and goes back if saving fails.
  const hidden = saving?.hideOnline ?? user?.hideOnline ?? false;
  const reminder = saving?.streakReminder ?? user?.streakReminder ?? false;

  return (
    <div className="game-zone set">
      <section aria-labelledby="set-typing">
        <h2 id="set-typing">Typing</h2>
        <Row id="set-size" title="Text size" about="The text you type, on every page.">
          <div className="set-sizes" role="group" aria-labelledby="set-size">
            {TEXT_SIZES.map((option) => (
              <button type="button" key={option} aria-pressed={size === option} onClick={() => { setSize(option); setTextSize(option); }}>{option[0].toUpperCase()}{option.slice(1)}</button>
            ))}
          </div>
        </Row>
        <p className="set-sample" aria-hidden="true"><span>The quick</span> brown fox</p>
        <Row id="set-sound" title="Typing sound" about="A soft click for each key, and a different one for a mistake.">
          <Switch id="set-sound" on={sound} onChange={onSound} />
        </Row>
        {!menuGrown && (
          <Row id="set-menu" title="Show everything" about="Rankings and My progress join the menu after your first test. Turn this on to see them now.">
            <Switch id="set-menu" on={fullMenu} onChange={onFullMenu} />
          </Row>
        )}
        <Row id="set-exam" title="Exam practice" about={<>Practice for government typing tests such as SSC and RRB. Turn it on to add it to the menu.{examMenu && <> <Link to="/exam">Open it now</Link></>}</>}>
          <Switch id="set-exam" on={examMenu} onChange={onExamMenu} />
        </Row>
      </section>

      {user ? (
        <section aria-labelledby="set-account">
          <h2 id="set-account">Account</h2>
          <NameRow name={user.name} onSave={(name) => onChange({ name })} />
          <Row id="set-online" title="Show me in the online list" about="Your name, best speed and today’s typing time, for everyone who opens the list. You still count as online when this is off.">
            <Switch id="set-online" on={!hidden} busy={saving !== null} onChange={(on) => void save({ hideOnline: !on })} />
          </Row>
          {(reminderHour !== null || user.streakReminder) && (
            <Row id="set-reminder" title="Streak reminder" about={<>One email on a day you haven’t typed yet, when you have a streak to keep{reminderHour !== null && <>. It comes shortly after {localTime(reminderHour)}</>}.</>}>
              <Switch id="set-reminder" on={reminder} busy={saving !== null} onChange={(on) => void save({ streakReminder: on })} />
            </Row>
          )}
          <p className="set-error" role="alert">{error}</p>
          <DeleteRow token={token} onDeleted={onDeleted} />
        </section>
      ) : (
        <p className="set-guest"><Link to="/login">Sign in</Link> to choose who sees you online.</p>
      )}
      <p className="set-guest set-privacy"><Link to="/privacy">Privacy</Link>: what KeyRush keeps and who can see it.</p>
    </div>
  );
}
