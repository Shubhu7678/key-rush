const TOKEN_KEY = 'keyrush-token';
const RENEW_AFTER_MS = 24 * 60 * 60_000;

/** Who a login belongs to and when it was given. The server is the one that checks it is real. */
function read(token: string | null) {
  try {
    const part = token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { sub, iat } = JSON.parse(atob(part)) as { sub?: string; iat?: number };
    return sub && iat ? { sub, iat } : null;
  } catch {
    return null;
  }
}

function newerForSameAccount(next: string | null, token: string) {
  const [theirs, ours] = [read(next), read(token)];
  return Boolean(theirs && ours && theirs.sub === ours.sub && theirs.iat > ours.iat);
}

/** The page keeps the login it opened with. If that one was renewed since, here or in another tab, the newer one is used. */
export function newestLogin(token: string) {
  const stored = localStorage.getItem(TOKEN_KEY);
  return stored && newerForSameAccount(stored, token) ? stored : token;
}

/** Keeps a renewed login, unless the player has signed out or switched account in the meantime. */
export function keepRenewedLogin(next: string) {
  const stored = localStorage.getItem(TOKEN_KEY);
  if (stored && newerForSameAccount(next, stored)) localStorage.setItem(TOKEN_KEY, next);
}

/** The id of the account a login belongs to. */
export const accountOf = (token: string) => read(token)?.sub ?? null;

export function loginNeedsRenewal(token: string, now = Date.now()) {
  const login = read(newestLogin(token));
  return Boolean(login && now - login.iat * 1000 >= RENEW_AFTER_MS);
}
