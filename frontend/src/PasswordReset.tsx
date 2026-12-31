import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { requestPasswordReset, resetPassword, turnOffReminder, type Account } from './api';
import { TypingLine } from './AuthArt';
import Logo from './Logo';

function Shell({ title, subtitle, back = { to: '/login', label: 'Back to sign in' }, children }: { title: string; subtitle: string; back?: { to: string; label: string }; children?: ReactNode }) {
  return (
    <div className="auth-layout">
      <aside className="auth-art">
        <div className="auth-art-top">
          <Link className="brand brand-light" to="/" aria-label="KeyRush home">
            <span className="brand-mark"><Logo size={40} /></span>
            <span>KeyRush<span className="brand-period">.</span></span>
          </Link>
        </div>
        <div className="auth-art-copy"><TypingLine /></div>
      </aside>
      <main className="auth-main">
        <div className="auth-main-top"><Link className="auth-back" to={back.to}><ArrowLeft size={16} /> {back.label}</Link></div>
        <div className="auth-form-wrap">
          <div className="auth-mark" aria-hidden="true"><Logo size={40} /></div>
          <h1 className="auth-title">{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}

const messageOf = (reason: unknown) => (reason instanceof Error ? reason.message : 'Something went wrong. Please try again.');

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
    <Shell title="Check your email" subtitle={`If ${sentTo} has a KeyRush account, a link to choose a new password is on its way. It works for 30 minutes.`}>
      <p className="auth-switch">Nothing there? Check your spam folder, or <button type="button" className="auth-text" onClick={() => setSentTo('')}>try again</button></p>
    </Shell>
  );
  return (
    <Shell title="Forgot your password?" subtitle="Enter your email and we’ll send you a link to choose a new one.">
      <form className="auth-form" onSubmit={submit}>
        <label className="field-label">
          Email address
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required autoFocus />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={loading}>{loading ? 'Sending…' : 'Send the link'}</button>
      </form>
    </Shell>
  );
}

/** Opened from the email. The token sits after the #, so it is never sent to a server until the form is. */
export function ResetPage({ onAuth }: { onAuth: (result: { token: string; user: Account }) => Promise<void> }) {
  const { hash } = useLocation();
  const token = hash.slice(1);
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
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
    <Shell title="This link is not complete" subtitle="Open the full link from the email, or ask for a new one.">
      <Link className="primary-button auth-submit" to="/forgot">Send a new link</Link>
    </Shell>
  );
  return (
    <Shell title="Choose a new password" subtitle="You’ll be signed in here, and signed out on your other devices.">
      <form className="auth-form" onSubmit={submit}>
        <div className="field-label">
          <label htmlFor="new-password">New password</label>
          <span className="password-field">
            <input id="new-password" type={shown ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required minLength={8} maxLength={72} autoFocus />
            <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown}>{shown ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </span>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={loading}>{loading ? 'One moment…' : 'Save and sign in'}</button>
      </form>
      <p className="auth-switch">Link not working? <Link to="/forgot">Send a new one</Link></p>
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
      back={{ to: '/', label: 'Back to KeyRush' }}
      title={state === 'asking' ? 'Turning it off…' : state === 'off' ? 'Streak reminder is off' : 'That didn’t work'}
      subtitle={state === 'asking' ? 'One moment.' : state === 'off' ? 'You won’t get this email again. You can turn it back on in Settings.' : state}
    />
  );
}
