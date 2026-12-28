import type { ReactNode } from 'react';
import { Trophy } from 'lucide-react';
import type { RaceState } from './api';
import { Confetti } from './LessonResults';
import RaceCar from './RaceCar';
import { ordinal } from './RaceRecord';

interface RaceFinishProps {
  /** Every racer in finishing order; those still on the road are ordered by how far they are. */
  standings: RaceState['racers'];
  playerId: string;
  length: number;
  colorOf: (racerId: string) => string;
  accuracy: number;
  xp: number | null;
  note: string;
  children: ReactNode;
}

/** The end of a race: the first three on a podium with their cars, then your own numbers. */
export default function RaceFinish({ standings, playerId, length, colorOf, accuracy, xp, note, children }: RaceFinishProps) {
  const place = standings.findIndex((racer) => racer.id === playerId) + 1;
  const own = standings[place - 1];
  const won = place === 1;
  // The winner is measured against the runner-up, everyone else against the winner.
  const rival = standings[won ? 1 : 0];
  const margin = rival ? Math.abs((own?.wpm ?? 0) - rival.wpm) : 0;
  // Only worth saying while someone is still on the road.
  const onRoad = (racer: RaceState['racers'][number]) => (racer.finishedAt ? '' : `${Math.min(99, Math.round(racer.progress / length * 100))}% there`);
  const name = (racer: RaceState['racers'][number]) => (racer.id === playerId ? 'You' : racer.name);

  return (
    <section className={`rf ${won ? 'rf-win' : ''}`} aria-live="polite">
      {won && <Confetti pieces={90} />}
      <header>
        <h1>{won ? 'You won the race!' : `You finished ${ordinal(place)}`}</h1>
        <p>{rival && margin > 0 ? `${margin} WPM ${won ? `ahead of ${rival.name}` : `behind ${rival.name}`}` : won ? 'First across the line' : 'So close. Go again.'}</p>
      </header>

      {/* The car is parked on its step, and the step carries the name and the speed. */}
      <ol className="rf-podium">
        {standings.slice(0, 3).map((racer, index) => (
          <li className={`rf-step rf-step-${index + 1} ${racer.id === playerId ? 'rf-you' : ''}`} key={racer.id}>
            {index === 0 && <Trophy className="rf-cup" size={18} aria-label="Winner" />}
            <span className="rf-car"><RaceCar color={colorOf(racer.id)} /></span>
            <span className="rf-block">
              <em>{ordinal(index + 1)}</em>
              <b>{racer.wpm}<small>WPM</small></b>
              <strong>{name(racer)}</strong>
              {onRoad(racer) && <small>{onRoad(racer)}</small>}
            </span>
          </li>
        ))}
      </ol>
      {standings.slice(3).map((racer, index) => (
        <p className="rf-rest" key={racer.id}>
          <b>{ordinal(index + 4)}</b><RaceCar color={colorOf(racer.id)} /><span>{name(racer)}</span><small>{racer.wpm} WPM{onRoad(racer) && ` · ${onRoad(racer)}`}</small>
        </p>
      ))}

      {/* Your speed is already on your step, so this line has only what the podium doesn't. */}
      <dl className="rf-stats">
        <div><dt>accuracy</dt><dd>{accuracy}%</dd></div>
        <div><dt>{own?.mistakes === 1 ? 'mistake' : 'mistakes'}</dt><dd>{own?.mistakes ?? 0}</dd></div>
        {xp !== null && <div className="rf-xp"><dt>XP</dt><dd>+{xp}</dd></div>}
      </dl>
      <div className="rf-actions">{children}</div>
      {note && <p className="rf-note">{note}</p>}
    </section>
  );
}
