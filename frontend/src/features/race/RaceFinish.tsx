import type { CSSProperties, ReactNode } from 'react';
import { Check, Trophy } from 'lucide-react';
import type { RaceState } from '../../api';
import Confetti from '../../components/Confetti';
import { ordinal } from '../../lib/format';
import RaceCar from './RaceCar';
import { t, tx } from '../../lib/i18n';

interface RaceFinishProps {
  /** Every racer in finishing order; those still on the road are ordered by how far they are. */
  standings: RaceState['racers'];
  playerId: string;
  length: number;
  colorOf: (racerId: string) => string;
  accuracy: number;
  signedIn: boolean;
  xp: number | null;
  /** What today's typing time still needs, or ''. */
  timeNote: string;
  /** This race is the one that reached today's typing goal. */
  goalReached: boolean;
  note: string;
  children: ReactNode;
}

/** The end of a race: where you came, everyone's speed as lanes, then your own numbers. */
export default function RaceFinish({ standings, playerId, length, colorOf, accuracy, signedIn, xp, timeNote, goalReached, note, children }: RaceFinishProps) {
  const place = standings.findIndex((racer) => racer.id === playerId) + 1;
  const own = standings[place - 1];
  const won = place === 1;
  // The winner is measured against the runner-up, everyone else against the winner.
  const rival = standings[won ? 1 : 0];
  const margin = rival ? Math.abs((own?.wpm ?? 0) - rival.wpm) : 0;
  const top = Math.max(1, ...standings.map((racer) => racer.wpm));

  return (
    <section className="rf" aria-live="polite">
      {won && <Confetti pieces={90} />}
      <header>
        <h1>{won ? t('You won the race!') : t('You finished {0}', ordinal(place))}</h1>
        <p>{rival && margin > 0 ? tx(won ? '{0} ahead of {1}' : '{0} behind {1}', <b>{t('{0} WPM', margin)}</b>, rival.name) : won ? t('First across the line') : t('So close. Go again.')}</p>
      </header>

      <ol className="rf-lanes">
        {standings.map((racer, index) => {
          const isYou = racer.id === playerId;
          return (
            <li className={isYou ? 'lbt-mine' : ''} style={{ '--share': racer.wpm / top, '--order': index } as CSSProperties} key={racer.id}>
              <span className={`rl-place ${index === 0 ? 'rl-place-win' : ''}`}>{index === 0 && <Trophy size={14} aria-hidden="true" />}{ordinal(index + 1)}</span>
              <strong className="rf-name" title={racer.name}>{isYou ? t('You') : racer.name}</strong>
              <span className="rf-lane"><i className="lbt-bar" aria-hidden="true" /><span className="rf-car" aria-hidden="true"><RaceCar color={colorOf(racer.id)} /></span></span>
              {/* Only worth saying while someone is still on the road. */}
              <span className="lbt-num">{tx('{0} wpm{1}', <strong>{racer.wpm}</strong>, !racer.finishedAt && <small>{t('{0}% there', Math.min(99, Math.round(racer.progress / length * 100)))}</small>)}</span>
            </li>
          );
        })}
      </ol>

      <dl className="rf-stats">
        <div><dt>{t('Speed')}</dt><dd>{own?.wpm ?? 0}<small>{t('wpm')}</small></dd></div>
        <div><dt>{t('Accuracy')}</dt><dd>{accuracy}%</dd></div>
        <div><dt>{t('Mistakes')}</dt><dd>{own?.mistakes ?? 0}</dd></div>
        {/* Its place is kept while the race is being saved, so the row does not move. */}
        {signedIn && <div className="rf-xp"><dt>{t('XP')}</dt><dd>{xp === null ? '–' : `+${xp}`}</dd></div>}
      </dl>
      <div className="run-results-actions">{children}</div>
      <p className="rf-note">{note || (goalReached ? <><Check size={16} aria-hidden="true" /><b>{timeNote}</b></> : timeNote)}</p>
    </section>
  );
}
