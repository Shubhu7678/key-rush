import { countryFlag, countryName } from '../../lib/countries';
import { t } from '../../lib/i18n';

export const number = (value: number) => value.toLocaleString();
export const percent = (part: number, whole: number) => (whole ? Math.round(part / whole * 100) : 0);
export const MODE_NAMES: Record<string, string> = { time: t('Time test'), words: t('Word test'), quote: t('Quote test'), lesson: t('Lessons'), daily: t('Daily challenge'), race: t('Races'), exam: t('Exam practice'), own: t('Own text') };

export const average = (values: number[]) => (values.length ? Math.round(values.reduce((total, value) => total + value, 0) / values.length) : 0);

const PAGE_NAMES: Record<string, string> = {
  '/': t('Speed test'), '/start': t('First test'), '/daily': t('Daily challenge'), '/exam': t('Exam practice'), '/own-text': t('Own text'), '/friends': t('Friends'), '/room': t('Race room'), '/privacy': t('Privacy'), '/game-zone': t('Race'), '/league': t('Weekly league'), '/leaderboard': t('Leaderboard'),
  '/learn': t('Learn to type'), '/stats': t('My progress'), '/admin': t('Admin'), '/login': t('Sign-in page'), '/signup': t('Sign-up page'), '/forgot': t('Forgot password'), '/reset': t('New password'),
};
export const pageName = (path: string) => PAGE_NAMES[path] ?? (path.startsWith('/u/') ? t('A profile') : path.startsWith('/challenge/') ? t('A challenge') : path);

/** "🇮🇳 Pune, India", or as much of it as is known. */
export function place({ country, city }: { country?: string | null; city?: string | null }) {
  if (!country) return '';
  return `${countryFlag(country)} ${city ? `${city}, ` : ''}${countryName(country)}`;
}
