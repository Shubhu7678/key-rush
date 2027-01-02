import { request } from './request';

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
}

export interface AdminUser { id: string; name: string; email: string; username: string | null; country: string | null; google: boolean; joinedAt: string; runs: number; bestWpm: number; seconds: number; lastActive: string | null }
export const getAdminUsers = (token: string, { sort, search, from, count }: { sort: 'newest' | 'active'; search: string; from: number; count: number }, signal?: AbortSignal) =>
  request<{ total: number; users: AdminUser[] }>(`/admin/users?${new URLSearchParams({ sort, from: String(from), count: String(count), ...(search ? { search } : {}) })}`, { signal }, token);

export function getAdminOverview(token: string, signal?: AbortSignal) {
  return request<AdminOverview>('/admin/overview', { signal }, token);
}

export interface Problem {
  id: string;
  source: 'app' | 'server';
  message: string;
  place?: string;
  stack?: string;
  crashed?: boolean;
  device?: string;
  browser?: string;
  count: number;
  firstAt: string;
  lastAt: string;
}

export function reportProblem(problem: { message: string; stack: string; path: string; crashed: boolean }) {
  return request<unknown>('/errors', { method: 'POST', body: JSON.stringify(problem) });
}

export function getProblems(token: string, signal?: AbortSignal) {
  return request<{ errors: Problem[] }>('/admin/errors', { signal }, token);
}

export function solveProblem(token: string, id: string) {
  return request<unknown>(`/admin/errors/${id}`, { method: 'DELETE' }, token);
}

interface Calls { today: number; week: number; refused: number; kinds: Array<{ kind: string; count: number }> }
export interface Usage { all: Calls; guests: Calls; people: Array<Calls & { id: string; name: string; email: string }> }
export const getUsage = (token: string, signal?: AbortSignal) => request<Usage>('/admin/usage', { signal }, token);
