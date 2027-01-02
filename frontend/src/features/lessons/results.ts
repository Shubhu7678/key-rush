import type { KeyStat } from '../../lib/keyStats';
import { t } from '../../lib/i18n';

export const PASSING_ACCURACY = 90;

export function getWeakKeys(keyStats: KeyStat[], limit = 3): KeyStat[] {
  return keyStats
    .filter((stat) => stat.mistakes > 0)
    .sort((a, b) => b.mistakes - a.mistakes || b.mistakes / b.attempts - a.mistakes / a.attempts)
    .slice(0, limit);
}

export function getResultHeadline(accuracy: number, kind: 'lesson' | 'test' = 'lesson') {
  if (accuracy < PASSING_ACCURACY) return t('Slow down and try once more');
  if (accuracy < 97) return t('Nice work, {0} complete', kind);
  return t('Excellent, very clean typing');
}
