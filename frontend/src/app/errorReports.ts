import { reportProblem } from '../api';

/** Enough to find a problem. A page that fails over and over must not send a report each time. */
const MOST = 5;
const sent = new Set<string>();

/** Not our problem: an extension, a script the browser hides, or a harmless notice about sizes. */
const NOISE = /^script error\.?$|resizeobserver loop|extension:\/\//i;
/** The connection or the server said no. The page already shows that, and the server keeps its own problems. */
const CONNECTION = /failed to fetch|networkerror|load failed|the operation was aborted|network connection was lost/i;

export function isWorthReporting(reason: unknown) {
  const { name = '', message = String(reason ?? ''), stack = '' } = (reason ?? {}) as Partial<Error>;
  return Boolean(message) && message !== '[object Object]' && name !== 'RequestError' && name !== 'AbortError'
    && !NOISE.test(message) && !NOISE.test(stack) && !CONNECTION.test(message);
}

export function noteProblem(reason: unknown, crashed = false) {
  const { message = String(reason ?? ''), stack = '' } = (reason ?? {}) as Partial<Error>;
  if (!isWorthReporting(reason) || sent.size >= MOST || sent.has(message)) return;
  sent.add(message);
  // On your own computer the browser console already says it.
  if (!import.meta.env.PROD || navigator.webdriver) return;
  reportProblem({ message: message.trim().slice(0, 500), stack: stack.slice(0, 4000), path: window.location.pathname.slice(0, 200), crashed }).catch(() => undefined);
}

/** Problems outside of drawing the page: in a click, a timer or an answer from the server. */
export function watchProblems() {
  window.addEventListener('error', (event) => noteProblem(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => noteProblem(event.reason));
}
