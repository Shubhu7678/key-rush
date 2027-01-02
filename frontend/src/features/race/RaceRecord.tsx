import { Trophy } from 'lucide-react';
import type { RaceMatch, RaceStats } from '../../api';
import { formatWhen, ordinal } from '../../lib/format';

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
  if (!match.place) return 'Race finished';
  if (match.place === 1) return match.size && match.size > 1 ? `Won against ${match.size - 1} ${match.size === 2 ? 'racer' : 'racers'}` : 'Won the race';
  return match.size ? `${ordinal(match.place)} of ${match.size}` : `Finished ${ordinal(match.place)}`;
}

export function MatchList({ matches, limit }: { matches: RaceMatch[]; limit?: number }) {
  return (
    <ol className="match-list">
      {matches.slice(0, limit).map((match) => (
        <li className={`match-row ${match.place === 1 ? 'match-row-win' : ''}`} key={match.id}>
          <PlaceBadge place={match.place} />
          <span className="match-title">{describeMatch(match)}</span>
          <span className="match-metric"><strong>{Math.round(match.wpm)}</strong> WPM</span>
          <span className="match-metric match-metric-secondary"><strong>{Math.round(match.accuracy)}%</strong> accuracy</span>
          <span className="match-xp">+{match.xpEarned} XP</span>
          <time className="match-when" dateTime={match.createdAt}>{formatWhen(match.createdAt)}</time>
        </li>
      ))}
    </ol>
  );
}
