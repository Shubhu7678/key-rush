import { useEffect, useState, type FormEvent } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { Link, useLocation } from 'react-router-dom';
import { getAuthOptions, signIn, signInWithGoogle, signUp, type Account } from '../../api';
import ThemeButton from '../../components/ThemeButton';
import type { Theme } from '../../hooks/useTheme';
import { guestSummary } from '../../lib/guestRuns';
import { KeepProgress, TypingLine } from './AuthArt';
import AuthLayout from './AuthLayout';
import PasswordField from './PasswordField';
import SignupCode, { getWaitingSignup, keepWaitingSignup, type WaitingSignup } from './SignupCode';

export type AuthResult = { token: string; user: Account };

interface AuthPageProps {
  mode: 'login' | 'signup';
  theme: Theme;
  onToggleTheme: () => void;
  onAuth: (result: AuthResult) => void;
}

export default function AuthPage({ mode, theme, onToggleTheme, onAuth }: AuthPageProps) {
  const isSignup = mode === 'signup';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const location = useLocation();
  const [waiting, setWaiting] = useState<WaitingSignup | null>(getWaitingSignup);
  const [canReset, setCanReset] = useState(false);
  useEffect(() => {
    if (isSignup) { setCanReset(false); return; }
    let cancelled = false;
    getAuthOptions().then(({ passwordReset }) => { if (!cancelled) setCanReset(passwordReset); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [isSignup]);
  // Read once: signing up moves these runs into the account while this page is still showing.
  const [saved] = useState(() => guestSummary());
  const keep = isSignup ? saved : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = isSignup
        ? await signUp(name, email, password)
        : await signIn(email, password);
      if ('signupId' in result) {
        const signup = { signupId: result.signupId, email: email.trim() };
        keepWaitingSignup(signup);
        setWaiting(signup);
      } else onAuth(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function submitGoogleCredential(credential?: string) {
    if (!credential) {
      setError('Google did not return a sign-in credential. Please try again.');
      return;
    }
    setGoogleLoading(true);
    setError('');
    try {
      onAuth(await signInWithGoogle(credential));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Google sign-in failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <AuthLayout
      art={keep ? <KeepProgress summary={keep} /> : <TypingLine />}
      back={{ to: '/', label: 'Back to practice' }}
      tools={<div className="appearance-controls"><ThemeButton theme={theme} onToggle={onToggleTheme} /></div>}
    >
      {isSignup && waiting ? <SignupCode key={waiting.signupId} signup={waiting} onAuth={onAuth} onBack={() => setWaiting(null)} /> : <>
      <h1 className="auth-title">{isSignup ? 'Create your account' : 'Welcome back'}</h1>
      <p className="auth-subtitle">{keep ? `Free, and your ${keep.tests === 1 ? 'test comes' : `${keep.tests} tests come`} with you.` : isSignup ? 'Free. It takes less than a minute.' : 'Sign in to continue where you left off.'}</p>
      {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
        <>
          <div className={`google-signin ${googleLoading ? 'google-signin-loading' : ''}`}>
            <GoogleLogin
              onSuccess={({ credential }) => void submitGoogleCredential(credential)}
              onError={() => setError('Google sign-in could not be completed. Please try again.')}
              text="continue_with"
              theme={theme === 'dark' ? 'filled_black' : 'outline'}
              shape="rectangular"
              logo_alignment="center"
              size="large"
              width={Math.min(380, window.innerWidth - 48)}
            />
          </div>
          <div className="auth-divider"><span>or use email</span></div>
        </>
      )}
      <form className="auth-form" onSubmit={submit}>
        {isSignup && (
          <label className="field-label">
            Your name
            <input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="What should we call you?" required minLength={2} maxLength={60} />
          </label>
        )}
        <label className="field-label">
          Email address
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" required />
        </label>
        <div className="field-label">
          <span className="auth-label-row">
            <label htmlFor="auth-password">Password</label>
            {canReset && <Link to="/forgot" state={{ email }}>Forgot password?</Link>}
          </span>
          <PasswordField id="auth-password" autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={setPassword} shown={showPassword} onShow={setShowPassword} placeholder={isSignup ? 'At least 8 characters' : 'Your password'} required minLength={isSignup ? 8 : undefined} />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={loading}>
          {loading ? 'One moment…' : keep ? 'Save my progress' : isSignup ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <p className="auth-switch">
        {isSignup ? 'Already have an account?' : 'New to KeyRush?'}{' '}
        <Link to={isSignup ? '/login' : '/signup'} state={location.state}>{isSignup ? 'Sign in' : 'Create an account'}</Link>
      </p>
      {isSignup && <p className="auth-switch auth-privacy">See <Link to="/privacy">what we keep</Link> about you.</p>}
      </>}
    </AuthLayout>
  );
}
