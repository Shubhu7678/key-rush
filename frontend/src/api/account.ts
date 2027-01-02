import { keepRenewedLogin } from './login';
import { remembered, request, timeZone } from './request';

export interface Account {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  country?: string | null;
  joinedAt?: string | null;
  isAdmin?: boolean;
  /** Left out of the list of people online. */
  hideOnline?: boolean;
  streakReminder?: boolean;
}

export interface ProfileChanges { name?: string; username?: string; country?: string; dailyMinutes?: number; hideOnline?: boolean; streakReminder?: boolean }

export function signIn(email: string, password: string) {
  return request<{ token: string; user: Account }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function signUp(name: string, email: string, password: string) {
  return request<{ token: string; user: Account } | { signupId: string }>('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

/** Finishes a sign-up with the code from the email. */
export function verifySignup(signupId: string, code: string) {
  return request<{ token: string; user: Account }>('/auth/signup/verify', { method: 'POST', body: JSON.stringify({ signupId, code }) });
}

export function resendSignupCode(signupId: string) {
  return request<{ sent: boolean }>('/auth/signup/resend', { method: 'POST', body: JSON.stringify({ signupId }) });
}

export function signInWithGoogle(credential: string) {
  return request<{ token: string; user: Account }>('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  });
}

/** What this server can do. The hour is when streak reminders go out, or null when it sends none. */
export function getAuthOptions() {
  return remembered<{ passwordReset: boolean; reminderHourUtc?: number | null }>('/auth/options', undefined, undefined, 10 * 60_000);
}

export function requestPasswordReset(email: string) {
  return request<{ sent: boolean }>('/auth/forgot', { method: 'POST', body: JSON.stringify({ email }) });
}

export function resetPassword(token: string, password: string) {
  return request<{ token: string; user: Account }>('/auth/reset', { method: 'POST', body: JSON.stringify({ token, password }) });
}

/** The "turn it off" link in a reminder. */
export function turnOffReminder(token: string) {
  return request<{ off: boolean }>('/reminders/off', { method: 'POST', body: JSON.stringify({ token }) });
}

/** Also renews the login now and then, so coming back within a week keeps someone signed in. */
export async function getCurrentAccount(token: string) {
  const { user, token: renewed } = await request<{ user: Account; token?: string }>('/auth/me', {}, token);
  if (renewed) keepRenewedLogin(renewed);
  return { user };
}

export function updateCountry(token: string, country: string) {
  return request<{ user: Account }>('/auth/me', { method: 'PATCH', body: JSON.stringify({ country }) }, token);
}

export function updateProfile(token: string, changes: ProfileChanges) {
  return request<{ user: Account }>('/auth/me', { method: 'PATCH', body: JSON.stringify(changes.streakReminder ? { ...changes, timeZone: timeZone() } : changes) }, token);
}

/** Answers 403 when the account has a password and it is missing or wrong. */
export const deleteAccount = (token: string, password: string) => request<{ deleted: boolean }>('/auth/me', { method: 'DELETE', body: JSON.stringify({ confirm: 'DELETE', ...(password ? { password } : {}) }) }, token);
