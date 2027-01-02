import { countryFlag, countryName } from '../../lib/countries';

export const number = (value: number) => value.toLocaleString();
export const percent = (part: number, whole: number) => (whole ? Math.round(part / whole * 100) : 0);
export const MODE_NAMES: Record<string, string> = { time: 'Time test', words: 'Word test', quote: 'Quote test', lesson: 'Lessons', daily: 'Daily challenge', race: 'Races', exam: 'Exam practice', own: 'Own text' };

export const average = (values: number[]) => (values.length ? Math.round(values.reduce((total, value) => total + value, 0) / values.length) : 0);

const PAGE_NAMES: Record<string, string> = {
  '/': 'Speed test', '/start': 'First test', '/daily': 'Daily challenge', '/exam': 'Exam practice', '/own-text': 'Own text', '/friends': 'Friends', '/room': 'Race room', '/privacy': 'Privacy', '/game-zone': 'Race', '/league': 'Weekly league', '/leaderboard': 'Leaderboard',
  '/learn': 'Learn to type', '/stats': 'My progress', '/admin': 'Admin', '/login': 'Sign-in page', '/signup': 'Sign-up page', '/forgot': 'Forgot password', '/reset': 'New password',
};
export const pageName = (path: string) => PAGE_NAMES[path] ?? (path.startsWith('/u/') ? 'A profile' : path.startsWith('/challenge/') ? 'A challenge' : path);

/** "🇮🇳 Pune, India", or as much of it as is known. */
export function place({ country, city }: { country?: string | null; city?: string | null }) {
  if (!country) return '';
  return `${countryFlag(country)} ${city ? `${city}, ` : ''}${countryName(country)}`;
}
