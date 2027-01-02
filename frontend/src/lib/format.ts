import { appLanguage, LOCALE, t } from './i18n';

export function ordinal(place: number) {
  // Hindi ordinals change with the sentence around them, and a number sign does not.
  if (appLanguage === 'hindi') return `#${place}`;
  const tens = place % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][place % 10] ?? 'th';
  return `${place}${place % 10 > 3 ? 'th' : suffix}`;
}

export function formatWhen(value: string) {
  const date = new Date(value);
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (days < 1) return date.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
  if (days < 7) return date.toLocaleDateString(LOCALE, { weekday: 'short' });
  return date.toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' });
}

export function formatClock(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

/** Time spent typing in words people read at a glance: "2h 10m", "14m", "45s". */
export function formatDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  if (hours) return t('{0}h {1}m', hours, minutes);
  if (minutes) return t('{0}m', minutes);
  return t('{0}s', Math.round(totalSeconds));
}

/** The letter in someone's circle. */
export const initial = (name: string) => name.trim().charAt(0).toUpperCase();

/** "run" or "runs", without the number. */
export const wordFor = (count: number, one: string, many = `${one}s`) => t(count === 1 ? one : many);

/** "1 run", "1,204 runs". */
export const plural = (count: number, one: string, many?: string) => `${count.toLocaleString()} ${wordFor(count, one, many)}`;

/** "3 Mar" */
export const shortDate = (value: string) => new Date(value).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });

/** A day such as "2026-03-10" in words. It is the same day wherever the reader is. */
export const dayText = (date: string, options: Intl.DateTimeFormatOptions) => utcDay(date).toLocaleDateString(LOCALE, { ...options, timeZone: 'UTC' });
export const utcDay = (date: string) => new Date(`${date}T00:00:00.000Z`);

/** How long a test is, for a button: "30s", "2 min". */
export const shortLength = (seconds: number) => (seconds < 60 ? t('{0}s', seconds) : t('{0} min', seconds / 60));

/** How long a test is, in a sentence: "30 seconds", "1 minute". */
export const fullLength = (seconds: number) => (seconds < 60 ? t('{0} seconds', seconds) : `${seconds / 60} ${wordFor(seconds / 60, 'minute')}`);

export function raceClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}
