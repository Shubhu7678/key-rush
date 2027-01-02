import { useEffect, useRef, useState, type FormEvent } from 'react';
import { resendSignupCode, verifySignup, type Account } from '../../api';
import { t, tx } from '../../lib/i18n';

export interface WaitingSignup { signupId: string; email: string }

const KEY = 'keyrush-signup';
const RESEND_AFTER = 30;

/** Kept for this tab, so reloading while fetching the code does not lose the sign-up. */
export function getWaitingSignup(): WaitingSignup | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function keepWaitingSignup(signup: WaitingSignup | null) {
  try {
    if (signup) sessionStorage.setItem(KEY, JSON.stringify(signup)); else sessionStorage.removeItem(KEY);
  } catch {
    // Without storage the step still works until the page is reloaded.
  }
}

/** The last step of signing up with email: the six digits that were sent there. */
export default function SignupCode({ signup, onAuth, onBack }: { signup: WaitingSignup; onAuth: (result: { token: string; user: Account }) => void | Promise<void>; onBack: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [checking, setChecking] = useState(false);
  const [wait, setWait] = useState(RESEND_AFTER);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  async function check(digits: string) {
    if (checking) return;
    setChecking(true);
    setError('');
    setNote('');
    try {
      const result = await verifySignup(signup.signupId, digits);
      keepWaitingSignup(null);
      await onAuth(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('Something went wrong. Please try again.'));
      setCode('');
      setChecking(false);
      input.current?.focus();
    }
  }

  async function resend() {
    setWait(RESEND_AFTER);
    setError('');
    setNote('');
    try {
      await resendSignupCode(signup.signupId);
      setNote(t('A new code is on its way. The old one no longer works.'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('Something went wrong. Please try again.'));
    }
    input.current?.focus();
  }

  return (
    <>
      <h1 className="auth-title">{t('Check your email')}</h1>
      <p className="auth-subtitle">{tx('We sent a 6-digit code to {0}. Enter it to finish making your account.', <b className="auth-email">{signup.email}</b>)}</p>
      <form className="auth-form" onSubmit={(event: FormEvent) => { event.preventDefault(); void check(code); }}>
        <label className="field-label">
          {t('Code')}
          <input ref={input} className="auth-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" title={t('The 6 digits from the email')} value={code} readOnly={checking} placeholder="000000" required autoFocus
            onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, '').slice(0, 6);
              setCode(digits);
              // The sixth digit is the only thing left to do, so there is no need to press the button too.
              if (digits.length === 6 && digits !== code) void check(digits);
            }} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={checking}>{checking ? t('One moment…') : t('Create account')}</button>
      </form>
      <p className="auth-switch" aria-live="polite">{note || t('Nothing there? Check your spam folder.')}</p>
      <p className="auth-switch auth-code-links">
        <button type="button" className="auth-text" disabled={wait > 0 || checking} onClick={() => void resend()}>{wait > 0 ? t('Send a new code in {0}s', wait) : t('Send a new code')}</button>
        <button type="button" className="auth-text" onClick={() => { keepWaitingSignup(null); onBack(); }}>{t('Use a different email')}</button>
      </p>
    </>
  );
}
