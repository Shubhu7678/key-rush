import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getCurrentAccount, RequestError, server, stopReads, updateCountry, updateProfile, type Account, type ProfileChanges } from '../api';
import { forgetAnswers } from '../api/answers';
import { loginNeedsRenewal, newestLogin } from '../api/login';
import type { AuthResult } from '../features/account/AuthPage';
import { detectCountry } from '../lib/countries';
import { importGuestRuns } from '../lib/guestRuns';
import { t } from '../lib/i18n';

const TOKEN_KEY = 'keyrush-token';
const RENEW_EVERY_MS = 60 * 60_000;

/** Only the server saying this sign-in is no good ends it. A server that is restarting or busy is asked again. */
const isSignedOut = (reason: unknown) => reason instanceof RequestError && (reason.status === 401 || reason.status === 404);

/** Who is signed in, and everything that changes it. */
export function useAccount() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) ?? '');
  const [user, setUser] = useState<Account | null>(null);
  const [checking, setChecking] = useState(Boolean(token));
  const navigate = useNavigate();
  const { state: arrival } = useLocation();

  useEffect(() => {
    if (!token) {
      setChecking(false);
      return;
    }
    let stopped = false;
    let timer: number | undefined;
    let waiting = false;
    const check = async (attempt: number) => {
      waiting = false;
      try {
        const { user: account } = await getCurrentAccount(token);
        if (stopped) return;
        await importGuestRuns(token);
        if (stopped) return;
        setUser(account);
        setChecking(false);
        // Accounts start without a country; fill it in from the browser so country rankings work straight away.
        const detected = account.country ? null : detectCountry();
        if (detected) updateCountry(token, detected).then(({ user: updated }) => { if (!stopped) setUser(updated); }).catch(() => undefined);
      } catch (reason) {
        if (stopped) return;
        if (isSignedOut(reason)) {
          if (localStorage.getItem(TOKEN_KEY) === newestLogin(token)) localStorage.removeItem(TOKEN_KEY);
          setToken('');
          setUser(null);
          setChecking(false);
          return;
        }
        if (attempt >= 3) setChecking(false);
        waiting = true;
        timer = window.setTimeout(() => void check(attempt + 1), Math.min(10_000, 1000 * 2 ** attempt));
      }
    };
    void check(0);
    const stop = server.onBack(() => { if (waiting) { window.clearTimeout(timer); void check(0); } });
    return () => { stopped = true; stop(); window.clearTimeout(timer); };
  }, [token]);

  // A tab can stay open for days, so coming back to it counts as a visit too.
  useEffect(() => {
    if (!token) return;
    let stopped = false;
    let asking = false;
    const renew = () => {
      if (asking || document.visibilityState !== 'visible' || !loginNeedsRenewal(token)) return;
      asking = true;
      getCurrentAccount(token)
        .catch((reason) => { if (!stopped && isSignedOut(reason)) signOut(); })
        .finally(() => { asking = false; });
    };
    const timer = window.setInterval(renew, RENEW_EVERY_MS);
    document.addEventListener('visibilitychange', renew);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener('visibilitychange', renew); };
  }, [token]);

  async function completeSignIn(result: AuthResult) {
    await importGuestRuns(result.token);
    localStorage.setItem(TOKEN_KEY, result.token);
    setToken(result.token);
    setUser(result.user);
    // Someone who signed up to see their rank is taken there.
    const { next, seconds } = (arrival ?? {}) as { next?: string; seconds?: number };
    navigate(next ?? '/', { state: next ? { seconds } : null });
  }

  function changeCountry(country: string) {
    if (!token) return;
    updateCountry(token, country).then(({ user: updated }) => setUser(updated)).catch(() => undefined);
  }

  /** Returns what went wrong, or null. */
  async function changeProfile(changes: ProfileChanges) {
    if (!token) return t('Sign in first.');
    try {
      const { user: updated } = await updateProfile(token, changes);
      setUser(updated);
      return null;
    } catch (reason) {
      return reason instanceof RequestError ? reason.message : t('Could not save this. Check your connection and try again.');
    }
  }

  function signOut() {
    localStorage.removeItem(TOKEN_KEY);
    forgetAnswers();
    stopReads(token);
    setToken('');
    setUser(null);
  }

  return { user, token, checking, completeSignIn, changeCountry, changeProfile, signOut };
}
