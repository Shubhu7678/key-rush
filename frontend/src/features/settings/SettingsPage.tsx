import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { deleteAccount, getAuthOptions, RequestError, type Account, type ProfileChanges } from '../../api';
import type { Language } from '../../lib/hindi';
import { setTextSize, TEXT_SIZES, textSize } from '../../lib/textSize';
import { appLanguage, changeAppLanguage, LOCALE, t, tx } from '../../lib/i18n';

/** The page starts again for this, so the language already in use is left alone. */
function pickAppLanguage(language: Language) {
  if (language !== appLanguage) changeAppLanguage(language);
}

interface SettingsPageProps {
  user: Account | null;
  language: Language;
  onLanguage: (language: Language) => void;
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
    setNote(problem ?? t('Saved.'));
    if (!problem) setDraft(next);
  }
  return (
    <Row id="set-name" title={t('Name')} about={note || t('What others see on leaderboards and in races.')}>
      <form className="set-form" onSubmit={save}>
        <input className="rm-input" value={draft} onChange={(event) => { setDraft(event.target.value); setNote(''); }} aria-labelledby="set-name" aria-describedby="set-name-about" autoComplete="name" minLength={2} maxLength={60} required />
        <button type="submit" className="secondary-button" disabled={saving || next === name || next.length < 2}>{t('Save')}</button>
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
      setError(needsPassword && !askPassword ? '' : reason instanceof RequestError ? reason.message : t('Could not reach KeyRush. Nothing was deleted.'));
      if (needsPassword) setAskPassword(true);
      setBusy(false);
    }
  }
  return (
    <>
      <Row id="set-delete" title={t('Delete account')} about={t('Removes your results, records, friends and certificates for good. Nobody can bring them back.')}>
        {!open && <button type="button" className="secondary-button" aria-describedby="set-delete-about" onClick={() => setOpen(true)}>{t('Delete account')}</button>}
      </Row>
      {open && (
        <form className="set-delete" onSubmit={remove}>
          <label htmlFor="set-delete-word">{t('Type DELETE to confirm')}</label>
          <input id="set-delete-word" className="rm-input" value={word} onChange={(event) => setWord(event.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus />
          {askPassword && <><label htmlFor="set-delete-password">{t('Your password')}</label><input id="set-delete-password" className="rm-input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" autoFocus /></>}
          <p className="set-error" role="alert">{error}</p>
          <div><button type="submit" className="set-danger" disabled={busy || word.trim().toUpperCase() !== 'DELETE' || (askPassword && !password)}>{busy ? t('Deleting…') : t('Delete for good')}</button>
            <button type="button" className="ex-quiet" onClick={() => { setOpen(false); setWord(''); setPassword(''); setAskPassword(false); setError(''); }}>{t('Keep my account')}</button></div>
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
const localTime = (hourUtc: number) => new Date(new Date().setUTCHours(hourUtc, 0, 0, 0)).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });

export default function SettingsPage({ user, language, onLanguage, sound, onSound, examMenu, onExamMenu, menuGrown, fullMenu, onFullMenu, onChange, token, onDeleted }: SettingsPageProps) {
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
        <h2 id="set-typing">{t('Typing')}</h2>
        <Row id="set-app-language" title={t('App language')} about={t('Menus, buttons and messages.')}>
          <div className="set-sizes" role="group" aria-labelledby="set-app-language">
            {/* Each in its own script, so it can be found again by someone who cannot read the other. */}
            <button type="button" lang="en" aria-pressed={appLanguage === 'english'} onClick={() => pickAppLanguage('english')}>English</button>
            <button type="button" lang="hi" aria-pressed={appLanguage === 'hindi'} onClick={() => pickAppLanguage('hindi')}>हिन्दी</button>
          </div>
        </Row>
        <Row id="set-language" title={t('Typing language')} about={language === 'hindi' ? t('The speed test is in Hindi. Turn on the Hindi keyboard of your device to type it.') : t('The language of the text in the speed test.')}>
          <div className="set-sizes" role="group" aria-labelledby="set-language">
            <button type="button" aria-pressed={language === 'english'} onClick={() => onLanguage('english')}>English</button>
            <button type="button" lang="hi" aria-pressed={language === 'hindi'} onClick={() => onLanguage('hindi')}>हिन्दी</button>
          </div>
        </Row>
        <Row id="set-size" title={t('Text size')} about={t('The text you type, on every page.')}>
          <div className="set-sizes" role="group" aria-labelledby="set-size">
            {TEXT_SIZES.map((option) => (
              <button type="button" key={option} aria-pressed={size === option} onClick={() => { setSize(option); setTextSize(option); }}>{t(option[0].toUpperCase() + option.slice(1))}</button>
            ))}
          </div>
        </Row>
        <p className="set-sample" aria-hidden="true">{tx('{0} brown fox', <span>{t('The quick')}</span>)}</p>
        <Row id="set-sound" title={t('Typing sound')} about={t('A soft click for each key, and a different one for a mistake.')}>
          <Switch id="set-sound" on={sound} onChange={onSound} />
        </Row>
        {!menuGrown && (
          <Row id="set-menu" title={t('Show everything')} about={t('Rankings and My progress join the menu after your first test. Turn this on to see them now.')}>
            <Switch id="set-menu" on={fullMenu} onChange={onFullMenu} />
          </Row>
        )}
        <Row id="set-exam" title={t('Exam practice')} about={<>{tx('Practice for government typing tests such as SSC and RRB. Turn it on to add it to the menu.{0}', examMenu && <> <Link to="/exam">{t('Open it now')}</Link></>)}</>}>
          <Switch id="set-exam" on={examMenu} onChange={onExamMenu} />
        </Row>
      </section>

      {user ? (
        <section aria-labelledby="set-account">
          <h2 id="set-account">{t('Account')}</h2>
          <NameRow name={user.name} onSave={(name) => onChange({ name })} />
          <Row id="set-online" title={t('Show me in the online list')} about={t('Your name, best speed and today’s typing time, for everyone who opens the list. You still count as online when this is off.')}>
            <Switch id="set-online" on={!hidden} busy={saving !== null} onChange={(on) => void save({ hideOnline: !on })} />
          </Row>
          {(reminderHour !== null || user.streakReminder) && (
            <Row id="set-reminder" title={t('Streak reminder')} about={<>{tx('One email on a day you haven’t typed yet, when you have a streak to keep{0}.', reminderHour !== null && <>{t('. It comes shortly after {0}', localTime(reminderHour))}</>)}</>}>
              <Switch id="set-reminder" on={reminder} busy={saving !== null} onChange={(on) => void save({ streakReminder: on })} />
            </Row>
          )}
          <p className="set-error" role="alert">{error}</p>
          <DeleteRow token={token} onDeleted={onDeleted} />
        </section>
      ) : (
        <p className="set-guest">{tx('{0} to choose who sees you online.', <Link to="/login">{t('Sign in')}</Link>)}</p>
      )}
      <p className="set-guest set-privacy">{tx('{0}: what KeyRush keeps and who can see it.', <Link to="/privacy">{t('Privacy')}</Link>)}</p>
    </div>
  );
}
