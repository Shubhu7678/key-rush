import { passages } from './passages.js';

export const dayKey = (date: Date) => date.toISOString().slice(0, 10);

/** The same passage for everyone on a given UTC day, moving one along the list each day. */
export function dailyPassage(date: string) {
  const day = Math.floor(Date.parse(`${date}T00:00:00.000Z`) / 86400000);
  return passages[((day % passages.length) + passages.length) % passages.length];
}
