import type { CSSProperties } from 'react';
import type { RaceRacer, RaceState } from '../../api';
import { ordinal } from '../../lib/format';
import RaceCar from './RaceCar';
import { t } from '../../lib/i18n';

interface RaceTrackProps {
  race: RaceState;
  /** You first, then your rivals. */
  lanes: RaceRacer[];
  playerId: string;
  placeOf: (racerId: string) => number;
  colorOf: (racerId: string, index: number) => string;
}

/** One lane per racer, and the countdown over them. */
export default function RaceTrack({ race, lanes, playerId, placeOf, colorOf }: RaceTrackProps) {
  const isCountdown = race.status === 'countdown';
  const isRunning = race.status === 'racing';
  return (
    <section className={`rx-track ${isCountdown ? 'rx-track-lineup' : ''}`} aria-label={t('Race track')}>
      {lanes.map((racer, index) => {
        const isYou = racer.id === playerId;
        const progress = Math.min(1, racer.progress / race.sentence.length);
        return (
          <div className={`rx-lane ${isYou ? 'rx-lane-you' : ''}`} key={racer.id}>
            <strong className="rx-name">{racer.name}</strong>
            <div className="rx-road">
              {/* cars wait short of the line until they have really finished, then cross it */}
              <span className={`rx-car ${isRunning && !racer.finishedAt && racer.progress > 0 ? 'rx-driving' : ''}`} style={{ '--at': racer.finishedAt ? 1 : 0, '--done': progress } as CSSProperties}><RaceCar color={colorOf(racer.id, index)} /></span>
            </div>
            <span className="rx-score">
              {racer.finishedAt && <b className={isYou ? 'rx-place rx-place-you' : 'rx-place'}>{ordinal(placeOf(racer.id))}</b>}
              <strong>{racer.wpm}</strong> <small>{t('wpm')}</small>
            </span>
          </div>
        );
      })}
      <span className="rx-finish" aria-hidden="true" />
      {isCountdown && <strong className="rx-countdown" role="timer" aria-live="assertive" key={race.countdownSeconds}>{race.countdownSeconds}</strong>}
    </section>
  );
}
