import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { requestPasswordReset, resetPassword, turnOffReminder, type Account } from '../../api';
import { TypingLine } from './AuthArt';
import AuthLayout from './AuthLayout';
import PasswordField from './PasswordField';
import { t, tx } from '../../lib/i18n';

function Shell({ title, subtitle, back = { to: '/login', label: t('Back to sign in') }, children }: { title: string; subtitle: string; back?: { to: string; label: string }; children?: ReactNode }) {
  return (
    <AuthLayout art={<TypingLine />} back={back}>
      <h1 className="auth-title">{title}</h1>
      <p className="auth-subtitle">{subtitle}</p>
      {children}
    </AuthLayout>
  );
}

const messageOf = (reason: unknown) => (reason instanceof Error ? reason.message : t('Something went wrong. Please try again.'));

/** Asks for the email address to send a reset link to. */
export function ForgotPage() {
  const { state } = useLocation();
  const [email, setEmail] = useState<string>((state as { email?: string } | null)?.email ?? '');
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await requestPasswordReset(email);
      setSentTo(email.trim());
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setLoading(false);
    }
  }

  // Never says whether the account exists.
  if (sentTo) return (
    <Shell title={t('Check your email')} subtitle={t('If {0} has a KeyRush account, a link to choose a new password is on its way. It works for 30 minutes.', sentTo)}>
      <p className="auth-switch">{tx('Nothing there? Check your spam folder, or {0}', <button type="button" className="auth-text" onClick={() => setSentTo('')}>{t('try again')}</button>)}</p>
    </Shell>
  );
  return (
    <Shell title={t('Forgot your password?')} subtitle={t('Enter your email and we’ll send you a link to choose a new one.')}>
      <form className="auth-form" onSubmit={submit}>
        <label className="field-label">
          {t('Email address')}
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t('you@example.com')} required autoFocus />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={loading}>{loading ? t('Sending…') : t('Send the link')}</button>
      </form>
    </Shell>
  );
}

/** Opened from the email. The token sits after the #, so it is never sent to a server until the form is. */
export function ResetPage({ onAuth }: { onAuth: (result: { token: string; user: Account }) => Promise<void> }) {
  const { hash } = useLocation();
  const token = hash.slice(1);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await onAuth(await resetPassword(token, password));
    } catch (reason) {
      setError(messageOf(reason));
      setLoading(false);
    }
  }

  if (!token) return (
    <Shell title={t('This link is not complete')} subtitle={t('Open the full link from the email, or ask for a new one.')}>
      <Link className="primary-button auth-submit" to="/forgot">{t('Send a new link')}</Link>
    </Shell>
  );
  return (
    <Shell title={t('Choose a new password')} subtitle={t('You’ll be signed in here, and signed out on your other devices.')}>
      <form className="auth-form" onSubmit={submit}>
        <div className="field-label">
          <label htmlFor="new-password">{t('New password')}</label>
          <PasswordField id="new-password" autoComplete="new-password" value={password} onChange={setPassword} shown={showPassword} onShow={setShowPassword} placeholder={t('At least 8 characters')} required minLength={8} maxLength={72} autoFocus />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={loading}>{loading ? t('One moment…') : t('Save and sign in')}</button>
      </form>
      <p className="auth-switch">{tx('Link not working? {0}', <Link to="/forgot">{t('Send a new one')}</Link>)}</p>
    </Shell>
  );
}

/** Opened from the link in a streak reminder. Works signed out, and one visit is enough. */
export function ReminderOffPage() {
  const { hash } = useLocation();
  const [state, setState] = useState<'asking' | 'off' | string>('asking');
  useEffect(() => {
    turnOffReminder(hash.slice(1)).then(() => setState('off')).catch((reason) => setState(messageOf(reason)));
  }, [hash]);
  return (
    <Shell
      back={{ to: '/', label: t('Back to KeyRush') }}
      title={state === 'asking' ? t('Turning it off…') : state === 'off' ? t('Streak reminder is off') : t('That didn’t work')}
      subtitle={state === 'asking' ? t('One moment.') : state === 'off' ? t('You won’t get this email again. You can turn it back on in Settings.') : state}
    />
  );
}
