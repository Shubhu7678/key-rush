import type { KeyStat } from '../../lib/keyStats';

export const PASSING_ACCURACY = 90;

export function getWeakKeys(keyStats: KeyStat[], limit = 3): KeyStat[] {
  return keyStats
    .filter((stat) => stat.mistakes > 0)
    .sort((a, b) => b.mistakes - a.mistakes || b.mistakes / b.attempts - a.mistakes / a.attempts)
    .slice(0, limit);
}

export function getResultHeadline(accuracy: number, kind: 'lesson' | 'test' = 'lesson') {
  if (accuracy < PASSING_ACCURACY) return 'Slow down and try once more';
  if (accuracy < 97) return `Nice work, ${kind} complete`;
  return 'Excellent, very clean typing';
}
