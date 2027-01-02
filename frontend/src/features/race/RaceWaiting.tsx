import { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import type { RaceRacer } from '../../api';
import { wordFor } from '../../lib/format';
import RaceCar from './RaceCar';
import { BOTS_JOIN_AFTER } from './rivals';
import { t, tx } from '../../lib/i18n';

interface RaceWaitingProps {
  lanes: RaceRacer[];
  playerId: string;
  colorOf: (racerId: string, index: number) => string;
  error: string;
}

/** The start line, while other typists are being found. */
export default function RaceWaiting({ lanes, playerId, colorOf, error }: RaceWaitingProps) {
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setWaited((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = BOTS_JOIN_AFTER - waited;
  return (
    <section className="rx-wait">
      <header>
        <div>
          <h1>{t('Lining up your race')}</h1>
          <p aria-live="polite">{t('Looking for other typists. Bots take any lane that stays empty.')}</p>
        </div>
        <p className="rx-wait-left">
          {left > 0
            ? <>{tx('{0} {1} left', <strong>{left}</strong>, wordFor(left, 'second'))}</>
            : t('Filling the last lanes…')}
        </p>
      </header>
      <div className="rx-start">
        <span className="rx-start-time" aria-hidden="true"><i style={{ animationDuration: `${BOTS_JOIN_AFTER}s` }} /></span>
        <ol>
          {[0, 1, 2, 3].map((slot) => {
            const racer = lanes[slot];
            return (
              <li className={racer ? 'rx-start-in' : ''} key={racer?.id ?? slot}>
                <strong>{racer?.name ?? t('Lane {0}', slot + 1)}</strong>
                <span className="rx-start-car">{racer && <RaceCar color={colorOf(racer.id, slot)} />}</span>
                <small>{!racer ? t('Searching…') : racer.id === playerId ? t('You’re ready') : t('Ready')}</small>
              </li>
            );
          })}
        </ol>
        <span className="rl-finish" aria-hidden="true" />
      </div>
      <p className="rx-tip"><Zap size={14} aria-hidden="true" /> {t('Accuracy wins races. A wrong letter doesn’t move your car.')}</p>
      {error && <p className="arena-error" role="alert">{error}</p>}
    </section>
  );
}
