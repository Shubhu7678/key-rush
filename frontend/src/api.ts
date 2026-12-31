import type { Busy } from './busy';
import { detectCountry } from './countries';
import { keepRenewedLogin, newestLogin } from './login';
import type { TypingDay } from './typingTime';

/** So the server knows which day it is for the player. */
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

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

export interface RankPlace {
  rank: number;
  total: number;
  nextWpm: number | null;
}

export interface TestRanking {
  seconds: number;
  best: number | null;
  players: number;
  world: RankPlace | null;
  country: RankPlace | null;
}

export interface PracticeResult {
  lessonId: string;
  sentence?: string;
  mode: 'lesson' | 'time' | 'words' | 'quote' | 'race' | 'daily' | 'exam' | 'own';
  dailyDate?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  timeLimitSeconds: 0 | 10 | 15 | 30 | 60 | 120 | 600 | 900;
  wordCount: number;
  quoteLength: 'short' | 'medium' | 'long';
  includePunctuation: boolean;
  includeNumbers: boolean;
  wpm: number;
  accuracy: number;
  mistakes: number;
  durationSeconds: number;
  keyStats?: KeyStat[];
  racePlace?: number;
  raceSize?: number;
  /** Exams only, and only at their real length. */
  passed?: boolean;
}

export interface KeyStat {
  key: string;
  attempts: number;
  mistakes: number;
}

export interface SavedSession extends PracticeResult {
  _id: string;
  createdAt: string;
  xpEarned?: number;
}

export interface UserStats {
  gamesPlayed: number;
  totalDurationSeconds: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
  totalMistakes: number;
  totalXp: number;
  todayRuns: number;
  dailyDoneToday?: boolean;
  /** Minutes a day the player wants to type. */
  dailyMinutes: number;
  /** The last seven days, today last. */
  typingWeek: TypingDay[];
  currentStreak: number;
  longestStreak: number;
  lessonsCompleted: number;
  lessonProgress: Array<{ lessonId: string; bestWpm: number }>;
  modeRecords: ModeStats[];
  activityDays: Array<{ date: string; runs: number }>;
  keyStats: KeyStat[];
  raceStats?: RaceStats;
}

export interface RaceMatch {
  id: string;
  place: number | null;
  size: number | null;
  wpm: number;
  accuracy: number;
  mistakes: number;
  durationSeconds: number;
  xpEarned: number;
  createdAt: string;
}

export interface RaceStats {
  races: number;
  rankedRaces: number;
  wins: number;
  podiums: number;
  averagePlace: number;
  bestWpm: number;
  averageWpm: number;
  currentWinStreak: number;
  bestWinStreak: number;
  recent: RaceMatch[];
}

export interface ModeStats {
  mode: 'time' | 'words';
  target: number;
  runs: number;
  averageWpm: number;
  bestWpm: number;
  bestAccuracy?: number;
  bestAt?: string;
  averageAccuracy: number;
}

export interface RaceRacer {
  id: string;
  name: string;
  isBot: boolean;
  progress: number;
  mistakes: number;
  wpm: number;
  finishedAt: number | null;
  /** Signed in, so they can be asked for a rematch. */
  hasAccount?: boolean;
}

export interface RaceState {
  id: string;
  sentence: string;
  status: 'waiting' | 'countdown' | 'racing' | 'finished';
  startedAt: number | null;
  countdownSeconds: number;
  elapsedSeconds: number;
  racers: RaceRacer[];
}

/** `wpm` is the player's usual speed (0 if unknown) and `races` how many they have run: bots are chosen to match. */
export async function joinRace(name: string, pace: { wpm: number; races: number }, token = '') {
  const response = await fetch(`${API_BASE}/races/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${newestLogin(token)}` } : {}) },
    body: JSON.stringify({ name, ...pace }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? 'Could not find a race.');
  return data as { playerId: string; race: RaceState };
}

export async function getRace(raceId: string) {
  const response = await fetch(`${API_BASE}/races/${raceId}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? 'Race connection lost.');
  return data as { race: RaceState };
}

export async function updateRaceProgress(raceId: string, playerId: string, typedText: string) {
  const response = await fetch(`${API_BASE}/races/${raceId}/progress`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, typedText }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? 'Could not update race progress.');
  return data as { race: RaceState };
}

const API_BASE = import.meta.env.VITE_API_URL ?? (import.meta.env.PROD
  ? 'https://key-rush-d6t3.vercel.app/api'
  : 'http://localhost:4000/api');

/** An answer from the server that says no. When the server cannot be reached at all, fetch throws its own error instead. */
export class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${newestLogin(token)}` } : {}),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(data.message ?? 'Something went wrong. Please try again.', response.status);
  return data as T;
}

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
  return request<{ passwordReset: boolean; reminderHourUtc?: number | null }>('/auth/options');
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

export function getSessions(token: string) {
  return request<{ sessions: SavedSession[] }>('/sessions', {}, token);
}

export function getStats(token: string) {
  return request<{ stats: UserStats }>(`/sessions/stats?timeZone=${encodeURIComponent(timeZone())}`, {}, token);
}

/** `runId` lets the server see that a run sent twice is the same one. Use `saveRun` in unsavedRuns.ts, which never loses it. */
export function saveSession(token: string, result: PracticeResult, runId: string) {
  return request<{ session: SavedSession }>('/sessions', {
    method: 'POST',
    // A connection that hangs is given up, so the player is told where the run is.
    signal: AbortSignal.timeout?.(20_000),
    body: JSON.stringify({ ...result, runId, timeZone: timeZone() }),
  }, token);
}

export function updateCountry(token: string, country: string) {
  return request<{ user: Account }>('/auth/me', { method: 'PATCH', body: JSON.stringify({ country }) }, token);
}

export function getRankings(token: string) {
  return request<{ country: string | null; tests: TestRanking[] }>('/sessions/rankings', {}, token);
}

export function updateProfile(token: string, changes: ProfileChanges) {
  return request<{ user: Account }>('/auth/me', { method: 'PATCH', body: JSON.stringify(changes.streakReminder ? { ...changes, timeZone: timeZone() } : changes) }, token);
}

export interface Challenge {
  code: string;
  name: string;
  username: string | null;
  country: string | null;
  source: 'race' | 'test' | 'challenge';
  passage: string;
  wpm: number;
  accuracy: number;
  durationMs: number;
  timeline: Array<[number, number]>;
  plays: number;
  beaten: number;
  createdAt: string;
}

export function createChallenge(token: string, run: { name?: string; source: Challenge['source']; passage: string; wpm: number; accuracy: number; timeline: Array<[number, number]> }) {
  return request<{ challenge: Challenge }>('/challenges', { method: 'POST', body: JSON.stringify(run) }, token || undefined);
}

export function getChallenge(code: string) {
  return request<{ challenge: Challenge }>(`/challenges/${encodeURIComponent(code)}`);
}

export function reportChallengeResult(code: string, won: boolean) {
  return request<{ plays: number; beaten: number }>(`/challenges/${encodeURIComponent(code)}/result`, { method: 'POST', body: JSON.stringify({ won }) });
}

export interface PublicProfile {
  name: string;
  username: string;
  country: string | null;
  joinedAt: string;
  gamesPlayed: number;
  totalDurationSeconds: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
  totalXp: number;
  raceWins: number;
  /** Online races played; missing from servers older than this field. */
  races?: number;
  modeRecords: ModeStats[];
  rankings: TestRanking[];
}

export function getPublicProfile(username: string) {
  return request<{ profile: PublicProfile }>(`/public/users/${encodeURIComponent(username)}`);
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  username: string | null;
  country: string | null;
  wpm: number;
  accuracy: number;
  at: string;
  isYou: boolean;
}

export function getLeaderboard(token: string, query: { seconds: number; country?: string | null; period: 'all' | 'week' }) {
  const params = new URLSearchParams({ seconds: String(query.seconds), period: query.period, ...(query.country ? { country: query.country } : {}) });
  return request<{ total: number; rows: LeaderboardRow[]; me: LeaderboardRow | null }>(`/public/leaderboard?${params}`, {}, token || undefined);
}

export interface AdminOverview {
  generatedAt: string;
  online: { total: number; signedIn: number; guests: number; visitors?: Array<{ id: string; name: string | null; since: string | null; country?: string | null; city?: string | null; device?: string | null; browser?: string | null; path?: string | null; games?: number; bestWpm?: number }> };
  logs: Array<{ id: string; type: string; message: string; at: string; person?: string | null; who?: string | null; wpm?: number | null }>;
  guests?: {
    runs: number; today: number; players: number; averageWpm: number;
    recent: Array<{ id: string; guest: string; mode: string; timeLimitSeconds: number; wordCount: number; wpm: number; accuracy: number; at: string; country?: string | null; city?: string | null; device?: string | null }>;
  };
  users: { total: number; newToday: number; newWeek: number; newMonth: number; activeToday: number; activeWeek: number; activeMonth: number };
  runs: { total: number; today: number; races: number; seconds: number; averageWpm: number; averageAccuracy: number };
  funnel: { signedUp: number; playedOnce: number; playedFive: number; cameBack: number };
  challenges: { created: number; plays: number; beaten: number };
  daily: Array<{ date: string; signups: number; runs: number; activeUsers: number }>;
  modes: Array<{ label: string; count: number }>;
  countries: Array<{ code: string | null; count: number }>;
  providers: Array<{ label: string; count: number }>;
  speeds: Array<{ from: number; count: number }>;
  recentUsers: Array<{ id: string; name: string; email: string; username: string | null; country: string | null; google: boolean; joinedAt: string; runs: number; bestWpm: number }>;
  topUsers: Array<{ id: string; name: string; email: string; runs: number; bestWpm: number; seconds: number; lastActive: string }>;
}

export function getAdminOverview(token: string) {
  return request<AdminOverview>('/admin/overview', {}, token);
}

export function sendPresence(token: string, clientId: string, busy: Busy, hidden = false) {
  return request<{ online: number }>('/presence', { method: 'POST', body: JSON.stringify({ clientId, path: window.location.pathname, country: detectCountry(), busy, hidden, timeZone: timeZone() }) }, token || undefined);
}

export interface OnlinePeople {
  signedIn: number;
  guests: number;
  /** Signed in, but they asked not to be listed. */
  hidden?: number;
  /** Signed-in people, you last. At most 50, so it can be shorter than signedIn. */
  people: OnlinePerson[];
}

export interface OnlinePerson {
  id: string;
  name: string;
  username: string | null;
  country: string | null;
  bestWpm: number | null;
  busy: Busy;
  /** Typed today, where they live. Null when it is not known. */
  todaySeconds?: number | null;
  /** Their tab is open but not on screen. */
  away?: boolean;
  isYou: boolean;
}

/** A seat in a race that has already been set up. */
export interface JoinedRace { playerId: string; race: RaceState }
export interface IncomingInvite { id: string; name: string; wpm: number; /** You two just raced. */ rematch?: boolean; /** How long it stays open. */ leftMs?: number }
export interface SentInvite {
  id: string;
  name: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';
  /** What the other person is doing while the invite waits. */
  busy: Busy | 'away';
  /** How long the invite stays open. */
  leftMs?: number;
  playerId?: string;
  race?: RaceState;
}

/** Asks someone to race: a person from the online list, or a rival from the race just finished. They may have asked first, and then the race is on at once. */
export function sendInvite(token: string, to: { to: string } | { raceId: string; racerId: string }) {
  return request<{ invite?: SentInvite; joined?: JoinedRace }>('/invites', { method: 'POST', body: JSON.stringify(to) }, token);
}

export function getIncomingInvite(token: string) {
  return request<{ invite: IncomingInvite | null }>('/invites/incoming', {}, token);
}

export function getSentInvite(token: string, id: string) {
  return request<{ invite: SentInvite }>(`/invites/${id}`, {}, token);
}

export function cancelInvite(token: string, id: string) {
  return request<{ invite: SentInvite }>(`/invites/${id}/cancel`, { method: 'POST' }, token);
}

export function acceptInvite(token: string, id: string) {
  return request<{ joined: JoinedRace }>(`/invites/${id}/accept`, { method: 'POST' }, token);
}

export function declineInvite(token: string, id: string) {
  return request<void>(`/invites/${id}/decline`, { method: 'POST' }, token);
}

export function getOnlinePeople(token: string) {
  return request<OnlinePeople>('/presence', {}, token || undefined);
}

/** Fire-and-forget, so it still goes out while the tab is closing. */
export function leavePresence(clientId: string) {
  navigator.sendBeacon?.(`${API_BASE}/presence/leave`, JSON.stringify({ clientId }));
}

/** Tells the admin dashboard a game was played without an account. Speed and mode only, never the text. */
export function reportGuestRun(clientId: string, { lessonId, mode, timeLimitSeconds, wordCount, wpm, accuracy, durationSeconds }: PracticeResult) {
  return request<void>('/guests/runs', { method: 'POST', body: JSON.stringify({ clientId, lessonId, mode, timeLimitSeconds, wordCount, wpm, accuracy, durationSeconds, country: detectCountry() }) });
}

/** Hands in runs played earlier. `settled` are the ids that need not be sent again; an older server leaves it out. */
export function importSessions(token: string, runs: Array<PracticeResult & { playedAt: string; runId?: string }>, late = false) {
  return request<{ imported: number; settled?: string[] }>('/sessions/import', { method: 'POST', body: JSON.stringify({ runs, late, timeZone: timeZone() }) }, token);
}

export interface DailyChallenge {
  week?: Array<{ date: string; wpm: number | null }>;
  date: string;
  passage: string;
  endsInSeconds: number;
  players: number;
  streak: number;
  you: { rank: number; wpm: number; accuracy: number } | null;
  rows: Array<{ rank: number; name: string; username: string | null; country: string | null; wpm: number; accuracy: number; isYou: boolean }>;
}

export function getDaily(token: string) {
  return request<DailyChallenge>('/daily', {}, token || undefined);
}

export interface League {
  tier: number;
  tiers: string[];
  week: string;
  endsInSeconds: number;
  joined: boolean;
  promote: number;
  demote: number;
  last: { week: string; rank: number; size: number; from: number; to: number } | null;
  rows: Array<{ rank: number; name: string; username: string | null; country: string | null; xp: number; isYou: boolean }>;
}

export function getLeague(token: string) {
  return request<League>('/leagues', {}, token);
}

export interface FriendPerson {
  id: string;
  name: string;
  username: string | null;
  country: string | null;
  isYou: boolean;
  online: boolean;
  away?: boolean;
  busy: Busy;
  best: Record<15 | 30 | 60, { wpm: number; accuracy: number } | null>;
}
export interface FriendAsk { id: string; name: string; username: string | null }
export interface FriendsData { people: FriendPerson[]; incoming: FriendAsk[]; outgoing: FriendAsk[] }

export const getFriends = (token: string) => request<FriendsData>('/friends', {}, token);
export const getWaitingFriends = (token: string) => request<{ waiting: number }>('/friends/waiting', {}, token);
export const addFriend = (token: string, username: string) => request<{ status: 'asked' | 'friends'; name: string }>('/friends', { method: 'POST', body: JSON.stringify({ username }) }, token);
export const answerFriend = (token: string, id: string, yes: boolean) => request<unknown>(`/friends/${id}/${yes ? 'accept' : 'decline'}`, { method: 'POST' }, token);
/** Also takes back a request that has not been answered. */
export const removeFriend = (token: string, id: string) => request<unknown>(`/friends/${id}`, { method: 'DELETE' }, token);

export interface CertificateData { code: string; name: string; lessonId: string; seconds: number; wpm: number; accuracy: number; playedAt: string }

export const getCertificates = (token: string) => request<{ certificates: CertificateData[] }>('/certificates', {}, token);
export const getCertificate = (code: string) => request<{ certificate: CertificateData }>(`/certificates/${encodeURIComponent(code)}`);
export const createCertificate = (token: string, sessionId: string) => request<{ certificate: CertificateData }>('/certificates', { method: 'POST', body: JSON.stringify({ sessionId }) }, token);

/** Your place in a room. The key is what proves it is yours. */
export interface RoomSeat { id: string; key: string }
export interface RoomState {
  code: string;
  most: number;
  /** Who can start the race. */
  host: string | null;
  you: string | null;
  players: Array<{ id: string; name: string; racing: boolean }>;
  /** The race about to start, for those with a seat in it. */
  race: RaceState | null;
  underWay: boolean;
}

const roomPost = <T>(path: string, body: object, token?: string) => request<T>(`/rooms${path}`, { method: 'POST', body: JSON.stringify(body) }, token || undefined);
export const createRoom = (token: string, name: string) => roomPost<{ seat: RoomSeat; room: RoomState }>('', { name }, token);
export const joinRoom = (token: string, code: string, name: string) => roomPost<{ seat: RoomSeat; room: RoomState }>(`/${encodeURIComponent(code)}/join`, { name }, token);
export const lookAtRoom = (code: string, key: string) => roomPost<{ room: RoomState }>(`/${encodeURIComponent(code)}/look`, { key });
export const startRoom = (code: string, key: string) => roomPost<{ room: RoomState }>(`/${encodeURIComponent(code)}/start`, { key });
export const leaveRoom = (code: string, key: string) => roomPost<unknown>(`/${encodeURIComponent(code)}/leave`, { key });

/** Answers 403 when the account has a password and it is missing or wrong. */
export const deleteAccount = (token: string, password: string) => request<{ deleted: boolean }>('/auth/me', { method: 'DELETE', body: JSON.stringify({ confirm: 'DELETE', ...(password ? { password } : {}) }) }, token);
