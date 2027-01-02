import { Trophy } from 'lucide-react';
import type { RaceMatch, RaceStats } from '../../api';
import { formatWhen, ordinal } from '../../lib/format';
import { t, tx } from '../../lib/i18n';

export function winRate(stats: RaceStats) {
  return stats.rankedRaces ? Math.round(stats.wins / stats.rankedRaces * 100) : 0;
}

export function PlaceBadge({ place, large = false }: { place: number | null; large?: boolean }) {
  const tier = place === 1 ? 'gold' : place === 2 ? 'silver' : place === 3 ? 'bronze' : 'plain';
  return (
    <span className={`place-badge place-badge-${tier} ${large ? 'place-badge-large' : ''}`}>
      {place === 1 && <Trophy size={large ? 18 : 13} aria-hidden="true" />}
      {place ? ordinal(place) : '–'}
    </span>
  );
}

export function describeMatch(match: RaceMatch) {
  if (!match.place) return t('Race finished');
  if (match.place === 1) return match.size && match.size > 1 ? t('Won against {0} {1}', match.size - 1, match.size === 2 ? t('racer') : t('racers')) : t('Won the race');
  return match.size ? t('{0} of {1}', ordinal(match.place), match.size) : t('Finished {0}', ordinal(match.place));
}

export function MatchList({ matches, limit }: { matches: RaceMatch[]; limit?: number }) {
  return (
    <ol className="match-list">
      {matches.slice(0, limit).map((match) => (
        <li className={`match-row ${match.place === 1 ? 'match-row-win' : ''}`} key={match.id}>
          <PlaceBadge place={match.place} />
          <span className="match-title">{describeMatch(match)}</span>
          <span className="match-metric">{tx('{0} WPM', <strong>{Math.round(match.wpm)}</strong>)}</span>
          <span className="match-metric match-metric-secondary">{tx('{0} accuracy', <strong>{Math.round(match.accuracy)}%</strong>)}</span>
          <span className="match-xp">{t('+{0} XP', match.xpEarned)}</span>
          <time className="match-when" dateTime={match.createdAt}>{formatWhen(match.createdAt)}</time>
        </li>
      ))}
    </ol>
  );
}
